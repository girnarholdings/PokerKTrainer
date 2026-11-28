#![forbid(unsafe_code)]

use crate::cards::parse_board;
use crate::eval::evaluate_7_mask;
use crate::range::{parse_range, WeightedCombo};
use std::time::Instant;

#[derive(Debug, Clone)]
pub struct EquityRequest {
    pub hero: String,
    pub villain: String,
    pub board: String,
    pub samples: usize,
}

#[derive(Debug, Clone)]
pub struct EquityResult {
    pub hero_equity: f64,
    pub villain_equity: f64,
    pub tie_pct: f64,
    pub hero_combos: usize,
    pub villain_combos: usize,
    pub matchup_count: usize,
    pub exact: bool,
    pub iterations: u64,
    pub elapsed_ms: f64,
    pub threads: usize,
}

/// Fast deterministic SplitMix64 PRNG for zero-dependency parallel Monte Carlo.
#[derive(Clone)]
struct Rng64(u64);

impl Rng64 {
    #[inline]
    fn new(seed: u64) -> Self {
        Self(seed.wrapping_add(0x9e3779b97f4a7c15))
    }

    #[inline]
    fn next_u64(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9e3779b97f4a7c15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xbf58476d1ce4e5b9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94d049bb133111eb);
        z ^ (z >> 31)
    }

    #[inline]
    fn gen_range(&mut self, upper: usize) -> usize {
        (self.next_u64() as usize) % upper
    }
}

/// Compute multi-threaded range-vs-range equity in pure safe Rust.
/// Uses exact enumeration when total `(matchup * runout)` evaluations are <= 1_200_000,
/// otherwise uses parallel weighted Monte Carlo across all available CPU cores.
pub fn compute_equity(req: &EquityRequest) -> Result<EquityResult, String> {
    let start = Instant::now();
    let board_cards = parse_board(&req.board)?;
    if board_cards.len() == 1 || board_cards.len() == 2 {
        return Err("board must have 0 (preflop), 3 (flop), 4 (turn), or 5 (river) cards".into());
    }

    let mut board_mask: u64 = 0;
    for &c in &board_cards {
        board_mask |= c.bit();
    }

    let hero_range = parse_range(&req.hero, board_mask)?;
    let villain_range = parse_range(&req.villain, board_mask)?;

    // Build all non-overlapping hero-vs-villain matchups with combined weights
    let mut matchups: Vec<(u64, u64, f64)> = Vec::new();
    for h in &hero_range.combos {
        for v in &villain_range.combos {
            if (h.mask & v.mask) == 0 {
                matchups.push((h.mask, v.mask, h.weight * v.weight));
            }
        }
    }

    if matchups.is_empty() {
        return Err("hero and villain ranges have no non-overlapping card combinations".into());
    }

    let needed = 5 - board_cards.len();
    let rem_cards = 52 - board_cards.len() - 4;
    let runouts_per_matchup: u64 = match needed {
        0 => 1,
        1 => rem_cards as u64,
        2 => (rem_cards * (rem_cards - 1) / 2) as u64,
        _ => u64::MAX,
    };

    let total_exact_work = runouts_per_matchup.saturating_mul(matchups.len() as u64);
    let threads = std::thread::available_parallelism()
        .map(|n| n.get())
        .unwrap_or(4)
        .min(32);

    let (hero_eq, tie_eq, exact, iterations) = if needed <= 2 && total_exact_work <= 1_500_000 {
        eval_exact_parallel(&matchups, board_mask, needed, threads)
    } else {
        let target_samples = req.samples.clamp(5_000, 1_000_000);
        eval_mc_parallel(
            &matchups,
            &hero_range.combos,
            &villain_range.combos,
            board_mask,
            needed,
            target_samples,
            threads,
        )
    };

    let hero_pct = (hero_eq * 100.0).clamp(0.0, 100.0);
    let tie_pct = (tie_eq * 100.0).clamp(0.0, 100.0);
    let villain_pct = (100.0 - hero_pct).clamp(0.0, 100.0);

    Ok(EquityResult {
        hero_equity: hero_pct,
        villain_equity: villain_pct,
        tie_pct,
        hero_combos: hero_range.raw_combo_count,
        villain_combos: villain_range.raw_combo_count,
        matchup_count: matchups.len(),
        exact,
        iterations,
        elapsed_ms: start.elapsed().as_secs_f64() * 1000.0,
        threads,
    })
}

fn eval_exact_parallel(
    matchups: &[(u64, u64, f64)],
    board_mask: u64,
    needed: usize,
    threads: usize,
) -> (f64, f64, bool, u64) {
    let chunk_size = matchups.len().div_ceil(threads).max(1);

    let results: Vec<(f64, f64, f64, u64)> = std::thread::scope(|s| {
        let mut handles = Vec::new();
        for chunk in matchups.chunks(chunk_size) {
            handles.push(s.spawn(move || {
                let mut w_hero = 0.0f64;
                let mut w_tie = 0.0f64;
                let mut w_total = 0.0f64;
                let mut iters = 0u64;
                let mut deck = [0u64; 52];

                for &(hm, vm, w) in chunk {
                    let dead = board_mask | hm | vm;
                    let mut n_deck = 0usize;
                    for c in 0..52u8 {
                        let bit = 1u64 << c;
                        if (dead & bit) == 0 {
                            deck[n_deck] = bit;
                            n_deck += 1;
                        }
                    }

                    match needed {
                        0 => {
                            let hs = evaluate_7_mask(board_mask | hm);
                            let vs = evaluate_7_mask(board_mask | vm);
                            if hs > vs {
                                w_hero += w;
                            } else if hs == vs {
                                w_hero += 0.5 * w;
                                w_tie += w;
                            }
                            w_total += w;
                            iters += 1;
                        }
                        1 => {
                            let mut wins = 0u64;
                            let mut ties = 0u64;
                            for &b1 in &deck[..n_deck] {
                                let bm = board_mask | b1;
                                let hs = evaluate_7_mask(bm | hm);
                                let vs = evaluate_7_mask(bm | vm);
                                if hs > vs {
                                    wins += 1;
                                } else if hs == vs {
                                    ties += 1;
                                }
                            }
                            let n = n_deck as f64;
                            w_hero += w * ((wins as f64 + 0.5 * ties as f64) / n);
                            w_tie += w * (ties as f64 / n);
                            w_total += w;
                            iters += n_deck as u64;
                        }
                        2 => {
                            let mut wins = 0u64;
                            let mut ties = 0u64;
                            let mut count = 0u64;
                            for i in 0..n_deck {
                                let b1 = board_mask | deck[i];
                                for &b2 in &deck[(i + 1)..n_deck] {
                                    let bm = b1 | b2;
                                    let hs = evaluate_7_mask(bm | hm);
                                    let vs = evaluate_7_mask(bm | vm);
                                    if hs > vs {
                                        wins += 1;
                                    } else if hs == vs {
                                        ties += 1;
                                    }
                                    count += 1;
                                }
                            }
                            let n = count as f64;
                            w_hero += w * ((wins as f64 + 0.5 * ties as f64) / n);
                            w_tie += w * (ties as f64 / n);
                            w_total += w;
                            iters += count;
                        }
                        _ => unreachable!(),
                    }
                }
                (w_hero, w_tie, w_total, iters)
            }));
        }
        handles.into_iter().map(|h| h.join().unwrap()).collect()
    });

    let mut sum_hero = 0.0;
    let mut sum_tie = 0.0;
    let mut sum_total = 0.0;
    let mut total_iters = 0u64;
    for (h, t, tot, it) in results {
        sum_hero += h;
        sum_tie += t;
        sum_total += tot;
        total_iters += it;
    }

    (
        if sum_total > 0.0 {
            sum_hero / sum_total
        } else {
            0.5
        },
        if sum_total > 0.0 {
            sum_tie / sum_total
        } else {
            0.0
        },
        true,
        total_iters,
    )
}

fn eval_mc_parallel(
    matchups: &[(u64, u64, f64)],
    _hero: &[WeightedCombo],
    _villain: &[WeightedCombo],
    board_mask: u64,
    needed: usize,
    total_samples: usize,
    threads: usize,
) -> (f64, f64, bool, u64) {
    // Prefix sums for weighted matchup sampling
    let mut cdf = Vec::with_capacity(matchups.len());
    let mut total_w = 0.0;
    for &(_, _, w) in matchups {
        total_w += w;
        cdf.push(total_w);
    }

    let per_thread = total_samples.div_ceil(threads).max(1);
    let results: Vec<(f64, f64, u64)> = std::thread::scope(|s| {
        let mut handles = Vec::new();
        let cdf_ref = &cdf;
        for t in 0..threads {
            handles.push(s.spawn(move || {
                let mut rng = Rng64::new(0x504f_4b45_524b_0001u64 ^ ((t as u64 + 1) * 0x9e37_79b9));
                let mut hero_pts = 0.0f64;
                let mut ties = 0.0f64;
                let mut deck = [0u64; 52];

                for _ in 0..per_thread {
                    // Pick weighted matchup via binary search
                    let u = ((rng.next_u64() >> 11) as f64 / ((1u64 << 53) as f64)) * total_w;
                    let idx = match cdf_ref.binary_search_by(|v| v.total_cmp(&u)) {
                        Ok(i) | Err(i) => i.min(matchups.len() - 1),
                    };
                    let (hm, vm, _) = matchups[idx];
                    let dead = board_mask | hm | vm;

                    let mut n_deck = 0usize;
                    for c in 0..52u8 {
                        let bit = 1u64 << c;
                        if (dead & bit) == 0 {
                            deck[n_deck] = bit;
                            n_deck += 1;
                        }
                    }

                    // Partial Fisher-Yates for `needed` cards
                    let mut runout = board_mask;
                    for i in 0..needed {
                        let j = i + rng.gen_range(n_deck - i);
                        deck.swap(i, j);
                        runout |= deck[i];
                    }

                    let hs = evaluate_7_mask(runout | hm);
                    let vs = evaluate_7_mask(runout | vm);
                    if hs > vs {
                        hero_pts += 1.0;
                    } else if hs == vs {
                        hero_pts += 0.5;
                        ties += 1.0;
                    }
                }
                (hero_pts, ties, per_thread as u64)
            }));
        }
        handles.into_iter().map(|h| h.join().unwrap()).collect()
    });

    let mut pts = 0.0;
    let mut ties = 0.0;
    let mut iters = 0u64;
    for (p, t, n) in results {
        pts += p;
        ties += t;
        iters += n;
    }

    (
        pts / iters as f64,
        ties / iters as f64,
        false,
        iters,
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn aa_vs_kk_preflop_equity() {
        let res = compute_equity(&EquityRequest {
            hero: "AsAh".into(),
            villain: "KsKh".into(),
            board: "".into(),
            samples: 80_000,
        })
        .unwrap();
        assert!(!res.exact);
        assert!(res.hero_equity > 79.5 && res.hero_equity < 84.5);
    }

    #[test]
    fn exact_turn_flush_draw_equity() {
        // AsKs on Qs 7s 2d 9c vs QhQd (9 flush outs + 3 aces = 12 outs out of 44 -> ~27.27%)
        let res = compute_equity(&EquityRequest {
            hero: "AsKs".into(),
            villain: "QhQd".into(),
            board: "Qs 7s 2d 9c".into(),
            samples: 10_000,
        })
        .unwrap();
        assert!(res.exact);
        assert_eq!(res.iterations, 44);
        // 9 remaining spades exist, but 2s and 9s pair the board giving QhQd a full house -> 7 clean outs out of 44!
        assert!((res.hero_equity - (7.0 / 44.0 * 100.0)).abs() < 0.01);
    }
}
