#![forbid(unsafe_code)]

use std::net::{TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

pub struct BackendSupervisor {
    repo_root: PathBuf,
    solver_path: PathBuf,
    library_dir: Option<PathBuf>,
    backend_port: u16,
    child: Mutex<Option<Child>>,
    restarts: Mutex<u64>,
}

impl BackendSupervisor {
    pub fn start(
        repo_root: PathBuf,
        solver_path: PathBuf,
        library_dir: Option<PathBuf>,
    ) -> Result<Arc<Self>, String> {
        // Reserve an ephemeral loopback port for the internal viewer worker
        let listener = TcpListener::bind("127.0.0.1:0")
            .map_err(|e| format!("failed to allocate internal loopback port: {e}"))?;
        let backend_port = listener
            .local_addr()
            .map_err(|e| format!("failed to read internal port: {e}"))?
            .port();
        drop(listener);

        let sup = Arc::new(Self {
            repo_root,
            solver_path,
            library_dir,
            backend_port,
            child: Mutex::new(None),
            restarts: Mutex::new(0),
        });

        sup.spawn_worker()?;
        sup.wait_until_ready(Duration::from_secs(15))?;
        Ok(sup)
    }

    pub fn backend_port(&self) -> u16 {
        self.backend_port
    }

    pub fn restarts(&self) -> u64 {
        *self.restarts.lock().unwrap()
    }

    pub fn is_healthy(&self) -> bool {
        TcpStream::connect_timeout(
            &format!("127.0.0.1:{}", self.backend_port).parse().unwrap(),
            Duration::from_millis(250),
        )
        .is_ok()
    }

    pub fn ensure_alive(&self) -> Result<(), String> {
        let mut guard = self.child.lock().unwrap();
        let needs_restart = match guard.as_mut() {
            Some(c) => match c.try_wait() {
                Ok(Some(_)) => true,
                Ok(None) => false,
                Err(_) => true,
            },
            None => true,
        };
        if needs_restart {
            drop(guard);
            *self.restarts.lock().unwrap() += 1;
            self.spawn_worker()?;
            self.wait_until_ready(Duration::from_secs(10))?;
        }
        Ok(())
    }

    fn spawn_worker(&self) -> Result<(), String> {
        let server_py = self.repo_root.join("viewer").join("server.py");
        if !server_py.is_file() {
            return Err(format!("viewer server not found at {}", server_py.display()));
        }

        let mut cmd = Command::new("python3");
        cmd.arg(&server_py)
            .arg("--solver")
            .arg(&self.solver_path)
            .arg("--port")
            .arg(self.backend_port.to_string())
            .arg("--exit-with-parent")
            .arg(std::process::id().to_string())
            .env("POKERTRAINER_INTERNAL", "1")
            .current_dir(&self.repo_root)
            .stdin(Stdio::null())
            .stdout(Stdio::inherit())
            .stderr(Stdio::inherit());

        if let Some(ref lib) = self.library_dir {
            cmd.arg("--library").arg(lib);
        }

        let child = cmd
            .spawn()
            .map_err(|e| format!("failed to spawn internal viewer worker: {e}"))?;
        *self.child.lock().unwrap() = Some(child);
        Ok(())
    }

    fn wait_until_ready(&self, timeout: Duration) -> Result<(), String> {
        let deadline = Instant::now() + timeout;
        while Instant::now() < deadline {
            if self.is_healthy() {
                return Ok(());
            }
            std::thread::sleep(Duration::from_millis(80));
        }
        Err("internal viewer worker did not become ready in time".into())
    }

    pub fn shutdown(&self) {
        if let Ok(mut guard) = self.child.lock() {
            if let Some(mut c) = guard.take() {
                let _ = c.kill();
                let _ = c.wait();
            }
        }
    }

    pub fn solver_path(&self) -> &Path {
        &self.solver_path
    }
}

impl Drop for BackendSupervisor {
    fn drop(&mut self) {
        self.shutdown();
    }
}
