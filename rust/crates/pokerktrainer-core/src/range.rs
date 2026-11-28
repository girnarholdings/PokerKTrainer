#![forbid(unsafe_code)]

use crate::cards::{parse_rank, Card};

/// A single weighted two-card combo.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct WeightedCombo {
    pub c1: Card,
    pub c2: Card,
    pub mask: u64,
    pub weight: f64,
}

/// Summary statistics for a parsed range.
#[derive(Debug, Clone)]
pub struct RangeSummary {
    pub combos: Vec<WeightedCombo>,
    pub raw_combo_count: usize,
    pub weighted_combo_count: f64,
    pub pct_of_all_hands: f64,
}

/// Parse Pio/standard poker range syntax:
/// Supports:
/// - Pairs: `AA`, `JJ+`, `TT-77`
/// - Suited/offsuit: `AKs`, `AKo`, `AK`, `ATs+`, `KQs-K9s`, `76s-54s`
/// - Exact combos: `AsKh`, `AhAd`
/// - Weights: `AKs:0.5`, `QQ:0.75`
/// - Wildcards: `any`, `100%`, `random`
pub fn parse_range(input: &str, dead_mask: u64) -> Result<RangeSummary, String> {
    let mut weights = [0.0f64; 52 * 52];
    let trimmed = input.trim();
    if trimmed.is_empty() {
        return Err("range is empty".into());
    }

    for raw_token in trimmed.split(|c| c == ',' || c == ';' || c == '\n' || c == ' ') {
        let token = raw_token.trim();
        if token.is_empty() {
            continue;
        }
        let (hand_part, weight) = match token.split_once(':') {
            Some((h, w)) => {
                let parsed: f64 = w
                    .trim()
                    .parse()
                    .map_err(|_| format!("invalid weight '{w}' in '{token}'"))?;
                if !parsed.is_finite() || !(0.0..=1.0).contains(&parsed) {
                    return Err(format!("weight '{w}' must be between 0 and 1"));
                }
                (h.trim(), parsed)
            }
            None => (token, 1.0),
        };

        if weight == 0.0 {
            continue;
        }

        let lower = hand_part.to_ascii_lowercase();
        if lower == "any" || lower == "100%" || lower == "random" || lower == "xx" {
            for i in 0..52u8 {
                for j in (i + 1)..52u8 {
                    set_weight(&mut weights, Card(i), Card(j), weight);
                }
            }
            continue;
        }

        // Exact 4-char combo like AsKh
        if hand_part.len() == 4 && !hand_part.contains('-') && !hand_part.contains('+') {
            if let (Ok(c1), Ok(c2)) = (Card::parse(&hand_part[0..2]), Card::parse(&hand_part[2..4]))
            {
                if c1 == c2 {
                    return Err(format!("duplicate card in combo '{hand_part}'"));
                }
                set_weight(&mut weights, c1, c2, weight);
                continue;
            }
        }

        // Range with dash: e.g. TT-77, KQs-K9s, 76s-54s
        if let Some((start_s, end_s)) = hand_part.split_once('-') {
            apply_dash_range(&mut weights, start_s, end_s, weight)?;
            continue;
        }

        // Range with plus: e.g. JJ+, ATs+, ATo+, AT+
        if let Some(base) = hand_part.strip_suffix('+') {
            apply_plus_range(&mut weights, base, weight)?;
            continue;
        }

        // Single hand class: AA, AKs, AKo, AK
        apply_single_class(&mut weights, hand_part, weight)?;
    }

    let mut combos = Vec::new();
    let mut weighted_sum = 0.0;
    for i in 0..52usize {
        for j in (i + 1)..52usize {
            let w = weights[i * 52 + j];
            if w > 0.0 {
                let c1 = Card(i as u8);
                let c2 = Card(j as u8);
                let mask = c1.bit() | c2.bit();
                if (mask & dead_mask) == 0 {
                    combos.push(WeightedCombo {
                        c1,
                        c2,
                        mask,
                        weight: w,
                    });
                    weighted_sum += w;
                }
            }
        }
    }

    if combos.is_empty() {
        return Err("no live combos remain in range after dead cards".into());
    }

    let total_live = count_live_combos(dead_mask) as f64;
    Ok(RangeSummary {
        raw_combo_count: combos.len(),
        weighted_combo_count: weighted_sum,
        pct_of_all_hands: if total_live > 0.0 {
            (weighted_sum / total_live) * 100.0
        } else {
            0.0
        },
        combos,
    })
}

fn count_live_combos(dead_mask: u64) -> usize {
    let live = 52usize.saturating_sub(dead_mask.count_ones() as usize);
    live * live.saturating_sub(1) / 2
}

fn set_weight(weights: &mut [f64; 52 * 52], c1: Card, c2: Card, w: f64) {
    let (a, b) = if c1.0 < c2.0 {
        (c1.0 as usize, c2.0 as usize)
    } else {
        (c2.0 as usize, c1.0 as usize)
    };
    weights[a * 52 + b] = w;
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum SuitMode {
    Pair,
    Suited,
    Offsuit,
    Both,
}

fn parse_class(s: &str) -> Result<(u8, u8, SuitMode), String> {
    let chars: Vec<char> = s.chars().collect();
    if chars.len() < 2 || chars.len() > 3 {
        return Err(format!("invalid hand class '{s}'"));
    }
    let r1 = parse_rank(chars[0]).ok_or_else(|| format!("invalid rank in '{s}'"))?;
    let r2 = parse_rank(chars[1]).ok_or_else(|| format!("invalid rank in '{s}'"))?;
    let (hi, lo) = if r1 >= r2 { (r1, r2) } else { (r2, r1) };
    if chars.len() == 2 {
        if hi == lo {
            Ok((hi, lo, SuitMode::Pair))
        } else {
            Ok((hi, lo, SuitMode::Both))
        }
    } else {
        if hi == lo {
            return Err(format!("pair '{s}' cannot have suit modifier"));
        }
        match chars[2].to_ascii_lowercase() {
            's' => Ok((hi, lo, SuitMode::Suited)),
            'o' => Ok((hi, lo, SuitMode::Offsuit)),
            _ => Err(format!("invalid suit modifier in '{s}'")),
        }
    }
}

fn fill_class(weights: &mut [f64; 52 * 52], hi: u8, lo: u8, mode: SuitMode, w: f64) {
    match mode {
        SuitMode::Pair => {
            for s1 in 0..4u8 {
                for s2 in (s1 + 1)..4u8 {
                    set_weight(
                        weights,
                        Card::new(hi, s1).unwrap(),
                        Card::new(hi, s2).unwrap(),
                        w,
                    );
                }
            }
        }
        SuitMode::Suited => {
            for s in 0..4u8 {
                set_weight(
                    weights,
                    Card::new(hi, s).unwrap(),
                    Card::new(lo, s).unwrap(),
                    w,
                );
            }
        }
        SuitMode::Offsuit => {
            for s1 in 0..4u8 {
                for s2 in 0..4u8 {
                    if s1 != s2 {
                        set_weight(
                            weights,
                            Card::new(hi, s1).unwrap(),
                            Card::new(lo, s2).unwrap(),
                            w,
                        );
                    }
                }
            }
        }
        SuitMode::Both => {
            fill_class(weights, hi, lo, SuitMode::Suited, w);
            fill_class(weights, hi, lo, SuitMode::Offsuit, w);
        }
    }
}

fn apply_single_class(weights: &mut [f64; 52 * 52], s: &str, w: f64) -> Result<(), String> {
    let (hi, lo, mode) = parse_class(s)?;
    fill_class(weights, hi, lo, mode, w);
    Ok(())
}

fn apply_plus_range(weights: &mut [f64; 52 * 52], base: &str, w: f64) -> Result<(), String> {
    let (hi, lo, mode) = parse_class(base)?;
    if mode == SuitMode::Pair {
        for r in hi..=12 {
            fill_class(weights, r, r, SuitMode::Pair, w);
        }
    } else {
        for r in lo..hi {
            fill_class(weights, hi, r, mode, w);
        }
    }
    Ok(())
}

fn apply_dash_range(
    weights: &mut [f64; 52 * 52],
    start_s: &str,
    end_s: &str,
    w: f64,
) -> Result<(), String> {
    let (h1, l1, m1) = parse_class(start_s)?;
    let (h2, l2, m2) = parse_class(end_s)?;
    if m1 != m2 {
        return Err(format!("mismatched range types '{start_s}-{end_s}'"));
    }
    if m1 == SuitMode::Pair {
        let (lo, hi) = if h1 <= h2 { (h1, h2) } else { (h2, h1) };
        for r in lo..=hi {
            fill_class(weights, r, r, SuitMode::Pair, w);
        }
    } else if h1 == h2 {
        let (lo, hi) = if l1 <= l2 { (l1, l2) } else { (l2, l1) };
        for r in lo..=hi {
            if r < h1 {
                fill_class(weights, h1, r, m1, w);
            }
        }
    } else if (h1 - l1) == (h2 - l2) {
        // Connectors / gappers like 76s-54s or T8s-75s
        let gap = h1 - l1;
        let (lo_h, hi_h) = if h1 <= h2 { (h1, h2) } else { (h2, h1) };
        for h in lo_h..=hi_h {
            fill_class(weights, h, h - gap, m1, w);
        }
    } else {
        return Err(format!("unsupported range span '{start_s}-{end_s}'"));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_standard_ranges() {
        let r = parse_range("AA,KK,AKs", 0).unwrap();
        assert_eq!(r.raw_combo_count, 6 + 6 + 4);

        let plus = parse_range("JJ+,ATs+", 0).unwrap();
        assert_eq!(plus.raw_combo_count, 4 * 6 + 4 * 4);

        let conn = parse_range("76s-54s:0.5", 0).unwrap();
        assert_eq!(conn.raw_combo_count, 12);
        assert!((conn.weighted_combo_count - 6.0).abs() < 1e-9);

        let all = parse_range("any", 0).unwrap();
        assert_eq!(all.raw_combo_count, 1326);
    }
}
