#![forbid(unsafe_code)]

use std::fmt;

pub const RANKS: [char; 13] = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'];
pub const SUITS: [char; 4] = ['c', 'd', 'h', 's'];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub struct Card(pub u8);

impl Card {
    #[inline]
    pub const fn new(rank: u8, suit: u8) -> Option<Self> {
        if rank < 13 && suit < 4 {
            Some(Self(rank * 4 + suit))
        } else {
            None
        }
    }

    #[inline]
    pub const fn rank(self) -> u8 {
        self.0 / 4
    }

    #[inline]
    pub const fn suit(self) -> u8 {
        self.0 % 4
    }

    #[inline]
    pub const fn bit(self) -> u64 {
        1u64 << self.0
    }

    pub fn parse(s: &str) -> Result<Self, String> {
        let bytes = s.as_bytes();
        if bytes.len() != 2 {
            return Err(format!("invalid card '{s}': expected 2 characters"));
        }
        let rank = parse_rank(bytes[0] as char)
            .ok_or_else(|| format!("invalid rank in card '{s}'"))?;
        let suit = parse_suit(bytes[1] as char)
            .ok_or_else(|| format!("invalid suit in card '{s}'"))?;
        Ok(Self(rank * 4 + suit))
    }
}

impl fmt::Display for Card {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(
            f,
            "{}{}",
            RANKS[self.rank() as usize],
            SUITS[self.suit() as usize]
        )
    }
}

#[inline]
pub fn parse_rank(c: char) -> Option<u8> {
    match c.to_ascii_uppercase() {
        '2' => Some(0),
        '3' => Some(1),
        '4' => Some(2),
        '5' => Some(3),
        '6' => Some(4),
        '7' => Some(5),
        '8' => Some(6),
        '9' => Some(7),
        'T' => Some(8),
        'J' => Some(9),
        'Q' => Some(10),
        'K' => Some(11),
        'A' => Some(12),
        _ => None,
    }
}

#[inline]
pub fn parse_suit(c: char) -> Option<u8> {
    match c.to_ascii_lowercase() {
        'c' => Some(0),
        'd' => Some(1),
        'h' => Some(2),
        's' => Some(3),
        _ => None,
    }
}

/// Parse a board string like "As Kh Td", "AsKhTd", or "As,Kh,Td,2c".
pub fn parse_board(input: &str) -> Result<Vec<Card>, String> {
    let cleaned: String = input
        .chars()
        .filter(|c| !c.is_whitespace() && *c != ',' && *c != '-' && *c != '/')
        .collect();
    if cleaned.is_empty() {
        return Ok(Vec::new());
    }
    if cleaned.len() % 2 != 0 {
        return Err(format!("board '{input}' has odd length"));
    }
    let count = cleaned.len() / 2;
    if count > 5 {
        return Err(format!("board has {count} cards (maximum 5)"));
    }
    let mut cards = Vec::with_capacity(count);
    let mut seen: u64 = 0;
    let bytes = cleaned.as_bytes();
    for chunk in bytes.chunks_exact(2) {
        let token = std::str::from_utf8(chunk).map_err(|_| "non-utf8 board".to_string())?;
        let card = Card::parse(token)?;
        if (seen & card.bit()) != 0 {
            return Err(format!("duplicate board card '{card}'"));
        }
        seen |= card.bit();
        cards.push(card);
    }
    Ok(cards)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_cards_and_board() {
        let c = Card::parse("As").unwrap();
        assert_eq!(c.rank(), 12);
        assert_eq!(c.suit(), 3);
        assert_eq!(c.to_string(), "As");

        let b = parse_board("Ks Qh 7d 2c").unwrap();
        assert_eq!(b.len(), 4);
        assert!(parse_board("As As Kh").is_err());
        assert!(parse_board("AsKhTd2c3s4h").is_err());
    }
}
