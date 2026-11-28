#![forbid(unsafe_code)]

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DecisionGrade {
    Perfect,
    Good,
    Inaccuracy,
    Mistake,
    Blunder,
}

impl DecisionGrade {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Perfect => "perfect",
            Self::Good => "good",
            Self::Inaccuracy => "inaccuracy",
            Self::Mistake => "mistake",
            Self::Blunder => "blunder",
        }
    }

    pub const fn label(self) -> &'static str {
        match self {
            Self::Perfect => "Best Move",
            Self::Good => "Acceptable",
            Self::Inaccuracy => "Inaccuracy",
            Self::Mistake => "Mistake",
            Self::Blunder => "Blunder",
        }
    }
}

#[derive(Debug, Clone)]
pub struct GradeResult {
    pub grade: DecisionGrade,
    pub ev_loss: f64,
    pub ev_loss_pct_pot: f64,
}

/// Grade a poker training decision by EV loss relative to the current pot and solver frequency.
pub fn grade_decision(ev_chosen: f64, ev_best: f64, freq_chosen: f64, pot: f64) -> GradeResult {
    let ev_loss = (ev_best - ev_chosen).max(0.0);
    let safe_pot = pot.max(1.0);
    let pct = (ev_loss / safe_pot) * 100.0;

    let grade = if pct <= 0.25 && freq_chosen >= 0.05 {
        DecisionGrade::Perfect
    } else if pct <= 1.25 {
        DecisionGrade::Good
    } else if pct <= 3.5 {
        DecisionGrade::Inaccuracy
    } else if pct <= 8.0 {
        DecisionGrade::Mistake
    } else {
        DecisionGrade::Blunder
    };

    GradeResult {
        grade,
        ev_loss,
        ev_loss_pct_pot: pct,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn grades_ev_loss_tiers() {
        assert_eq!(grade_decision(10.0, 10.0, 0.65, 100.0).grade, DecisionGrade::Perfect);
        assert_eq!(grade_decision(9.2, 10.0, 0.1, 100.0).grade, DecisionGrade::Good);
        assert_eq!(grade_decision(7.5, 10.0, 0.0, 100.0).grade, DecisionGrade::Inaccuracy);
        assert_eq!(grade_decision(4.0, 10.0, 0.0, 100.0).grade, DecisionGrade::Mistake);
        assert_eq!(grade_decision(0.0, 10.0, 0.0, 100.0).grade, DecisionGrade::Blunder);
    }
}
