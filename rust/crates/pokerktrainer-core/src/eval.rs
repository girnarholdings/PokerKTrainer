#![forbid(unsafe_code)]

use crate::cards::Card;

/// Evaluate a 7-card Hold'em hand (or 5/6 cards) into a strictly comparable u32 rank.
/// Higher u32 value = stronger hand.
/// Encoding: `(category << 20) | (k1 << 16) | (k2 << 12) | (k3 << 8) | (k4 << 4) | k5`
/// Categories:
/// 0 = High Card, 1 = Pair, 2 = Two Pair, 3 = Trips, 4 = Straight,
/// 5 = Flush, 6 = Full House, 7 = Quads, 8 = Straight Flush.
#[inline]
pub fn evaluate_cards(cards: &[Card]) -> u32 {
    let mut mask: u64 = 0;
    for &c in cards {
        mask |= c.bit();
    }
    evaluate_mask(mask)
}

#[inline]
pub fn evaluate_7_mask(mask: u64) -> u32 {
    evaluate_mask(mask)
}

/// Fast bitmask evaluator supporting 5, 6, or 7 cards.
#[inline]
pub fn evaluate_mask(mask: u64) -> u32 {
    let mut suit_masks = [0u16; 4];
    let mut rank_counts = [0u8; 13];
    let mut all_ranks: u16 = 0;

    let mut m = mask;
    while m != 0 {
        let idx = m.trailing_zeros() as usize;
        m &= m - 1;
        let r = idx >> 2;
        let s = idx & 3;
        suit_masks[s] |= 1u16 << r;
        rank_counts[r] += 1;
        all_ranks |= 1u16 << r;
    }

    // 1. Check Flush & Straight Flush
    let mut flush_suit: Option<usize> = None;
    for s in 0..4 {
        if suit_masks[s].count_ones() >= 5 {
            flush_suit = Some(s);
            break;
        }
    }

    if let Some(s) = flush_suit {
        let fm = suit_masks[s];
        if let Some(sf_high) = highest_straight(fm) {
            return pack(8, sf_high, 0, 0, 0, 0);
        }
        // Flush (can only be beaten by Quads or Full House, which can't coexist in <=7 cards with a 5-card flush)
        // Wait: in 7 cards, 5 flush cards + 2 other cards cannot form quads (max 3 of a rank) or full house (max 3+2? Wait: 5 distinct ranks in flush, so at most 2 pairs or trips if 2 offsuit match flush ranks -> never full house or quads!).
        // Therefore in <= 7 cards, a flush NEVER loses to quads or full house!
        let top5 = top_k_ranks(fm, 5);
        return pack(5, top5[0], top5[1], top5[2], top5[3], top5[4]);
    }

    // 2. Gather rank multiplicities from Ace down to 2
    let mut quads: Option<u32> = None;
    let mut trips = [None, None];
    let mut pairs = [None, None, None];
    let mut n_trips = 0usize;
    let mut n_pairs = 0usize;

    for r in (0..13).rev() {
        match rank_counts[r] {
            4 => quads = Some(r as u32),
            3 => {
                if n_trips < 2 {
                    trips[n_trips] = Some(r as u32);
                    n_trips += 1;
                }
            }
            2 => {
                if n_pairs < 3 {
                    pairs[n_pairs] = Some(r as u32);
                    n_pairs += 1;
                }
            }
            _ => {}
        }
    }

    // 3. Quads
    if let Some(q) = quads {
        let rem = all_ranks & !(1u16 << q);
        let kicker = highest_bit(rem);
        return pack(7, q, kicker, 0, 0, 0);
    }

    // 4. Full House
    if n_trips >= 1 && (n_trips >= 2 || n_pairs >= 1) {
        let t = trips[0].unwrap();
        let p = if n_trips >= 2 {
            trips[1].unwrap()
        } else {
            pairs[0].unwrap()
        };
        return pack(6, t, p, 0, 0, 0);
    }

    // 5. Straight
    if let Some(st_high) = highest_straight(all_ranks) {
        return pack(4, st_high, 0, 0, 0, 0);
    }

    // 6. Trips
    if n_trips >= 1 {
        let t = trips[0].unwrap();
        let rem = all_ranks & !(1u16 << t);
        let kickers = top_k_ranks(rem, 2);
        return pack(3, t, kickers[0], kickers[1], 0, 0);
    }

    // 7. Two Pair
    if n_pairs >= 2 {
        let p1 = pairs[0].unwrap();
        let p2 = pairs[1].unwrap();
        let rem = all_ranks & !((1u16 << p1) | (1u16 << p2));
        let kicker = highest_bit(rem);
        return pack(2, p1, p2, kicker, 0, 0);
    }

    // 8. One Pair
    if n_pairs == 1 {
        let p = pairs[0].unwrap();
        let rem = all_ranks & !(1u16 << p);
        let kickers = top_k_ranks(rem, 3);
        return pack(1, p, kickers[0], kickers[1], kickers[2], 0);
    }

    // 9. High Card
    let top5 = top_k_ranks(all_ranks, 5);
    pack(0, top5[0], top5[1], top5[2], top5[3], top5[4])
}

#[inline]
const fn pack(cat: u32, k1: u32, k2: u32, k3: u32, k4: u32, k5: u32) -> u32 {
    (cat << 20) | (k1 << 16) | (k2 << 12) | (k3 << 8) | (k4 << 4) | k5
}

#[inline]
fn highest_bit(bits: u16) -> u32 {
    if bits == 0 {
        0
    } else {
        15 - bits.leading_zeros()
    }
}

#[inline]
fn top_k_ranks(mut bits: u16, k: usize) -> [u32; 5] {
    let mut out = [0u32; 5];
    for slot in out.iter_mut().take(k) {
        if bits == 0 {
            break;
        }
        let r = 15 - bits.leading_zeros();
        *slot = r;
        bits &= !(1u16 << r);
    }
    out
}

#[inline]
fn highest_straight(rank_bits: u16) -> Option<u32> {
    // Check A-high (bits 8..=12) down to 6-high (bits 0..=4)
    for high in (4..=12).rev() {
        let window = 0b11111u16 << (high - 4);
        if (rank_bits & window) == window {
            return Some(high as u32);
        }
    }
    // Check Wheel (A-2-3-4-5): Ace is bit 12, 2..5 are bits 0..=3
    const WHEEL: u16 = (1 << 12) | 0b1111;
    if (rank_bits & WHEEL) == WHEEL {
        return Some(3); // 5-high straight
    }
    None
}

pub fn category_name(score: u32) -> &'static str {
    match score >> 20 {
        8 => "Straight Flush",
        7 => "Four of a Kind",
        6 => "Full House",
        5 => "Flush",
        4 => "Straight",
        3 => "Three of a Kind",
        2 => "Two Pair",
        1 => "One Pair",
        _ => "High Card",
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::cards::parse_board;

    fn score(s: &str) -> u32 {
        let mut cards = Vec::new();
        let cleaned: String = s.chars().filter(|c| !c.is_whitespace()).collect();
        for ch in cleaned.as_bytes().chunks_exact(2) {
            cards.push(Card::parse(std::str::from_utf8(ch).unwrap()).unwrap());
        }
        evaluate_cards(&cards)
    }

    #[test]
    fn hand_hierarchy_ordering() {
        let rf = score("As Ks Qs Js Ts 2c 3d");
        let sf_wheel = score("As 2s 3s 4s 5s Kd Qc");
        let quads = score("Ah Ad Ac As Kc 2d 3h");
        let fh = score("Kh Kd Kc 2s 2d Ac Jc");
        let flush = score("As 9s 7s 4s 2s Kc Qd");
        let straight = score("9h 8d 7c 6s 5h 2c 3d");
        let wheel = score("Ah 2d 3c 4s 5h Kd Qc");
        let trips = score("Qh Qd Qc As 9d 4c 2h");
        let two_pair = score("Ah Ad Ks Kd 9c 4d 2h");
        let pair = score("Ah Ad Ks Qd 9c 4d 2h");
        let high = score("Ah Kd Qs Jd 9c 4d 2h");

        assert!(rf > sf_wheel);
        assert!(sf_wheel > quads);
        assert!(quads > fh);
        assert!(fh > flush);
        assert!(flush > straight);
        assert!(straight > wheel);
        assert!(wheel > trips);
        assert!(trips > two_pair);
        assert!(two_pair > pair);
        assert!(pair > high);

        assert_eq!(category_name(rf), "Straight Flush");
        assert_eq!(category_name(quads), "Four of a Kind");
        assert_eq!(category_name(fh), "Full House");
        assert_eq!(category_name(wheel), "Straight");
        assert_eq!(parse_board("As Ks Qs").unwrap().len(), 3);
    }
}
