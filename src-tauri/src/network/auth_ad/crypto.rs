use argon2::{
  password_hash::{rand_core::OsRng, PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
  Algorithm, Argon2, Params, Version,
};
use sha2::{Digest, Sha256};
use std::time::{SystemTime, UNIX_EPOCH};

fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
  if a.len() != b.len() {
    return false;
  }
  let mut diff = 0u8;
  for (&x, &y) in a.iter().zip(b.iter()) {
    diff |= x ^ y;
  }
  diff == 0
}

fn legacy_sha256_hex(input: &[u8]) -> String {
  let digest = Sha256::digest(input);
  digest.iter().map(|b| format!("{b:02x}")).collect()
}

fn argon2id_instance() -> Argon2<'static> {
  Argon2::new(Algorithm::Argon2id, Version::V0x13, Params::DEFAULT)
}

/// Hashes a password with Argon2id and a cryptographically random salt (`OsRng`).
pub(super) fn hash_password(password: &str) -> Result<String, String> {
  let salt = SaltString::generate(&mut OsRng);
  argon2id_instance()
    .hash_password(password.as_bytes(), &salt)
    .map(|h| h.to_string())
    .map_err(|e| format!("Passwort-Hashing fehlgeschlagen: {e}"))
}

/// Returns `true` if a stored password hash uses a legacy format and should be upgraded to Argon2id.
pub(super) fn needs_rehash(stored: &str) -> bool {
  !stored.starts_with("$argon2id$")
}

/// Verifies a password against either an Argon2id PHC hash or a legacy `salt:sha256` hash.
pub(super) fn verify_password(password: &str, stored: &str) -> bool {
  if stored.starts_with("$argon2") {
    let Ok(parsed) = PasswordHash::new(stored) else {
      return false;
    };
    return argon2id_instance()
      .verify_password(password.as_bytes(), &parsed)
      .is_ok();
  }

  // Legacy fallback for pre-B9 accounts (`salt:sha256(salt:password)`)
  let Some((salt, expected_hex)) = stored.split_once(':') else {
    return false;
  };
  let computed = legacy_sha256_hex(format!("{salt}:{password}").as_bytes());
  constant_time_eq(computed.as_bytes(), expected_hex.as_bytes())
}

pub(super) fn now_ms() -> u64 {
  SystemTime::now()
    .duration_since(UNIX_EPOCH)
    .map(|d| d.as_millis() as u64)
    .unwrap_or(0)
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn argon2id_hash_uses_random_salt_and_verifies_password() {
    let h1 = hash_password("SicheresPasswort!2026").unwrap();
    let h2 = hash_password("SicheresPasswort!2026").unwrap();

    assert!(h1.starts_with("$argon2id$v=19$m=19456,t=2,p=1$"), "Must use hardened Argon2id params: {h1}");
    assert!(h2.starts_with("$argon2id$v=19$m=19456,t=2,p=1$"));
    assert_ne!(h1, h2, "Each hash must use a unique random salt");
    assert!(!needs_rehash(&h1));
    assert!(verify_password("SicheresPasswort!2026", &h1));
    assert!(!verify_password("FalschesPasswort", &h1));
    assert!(now_ms() > 1_700_000_000_000, "now_ms must return a real Unix epoch timestamp in ms");
  }

  #[test]
  fn legacy_sha256_hash_still_verifies_and_flags_rehash() {
    let legacy = format!("s12345:{}", legacy_sha256_hex(b"s12345:altesPasswort"));
    assert!(needs_rehash(&legacy));
    assert!(verify_password("altesPasswort", &legacy));
    assert!(!verify_password("falsch", &legacy));
  }
}
