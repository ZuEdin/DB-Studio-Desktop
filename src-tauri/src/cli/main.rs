mod benchmark;
mod commands;

#[cfg(test)]
mod tests;

use std::env;
use std::process;

fn main() {
  let args: Vec<String> = env::args().collect();
  if let Err(err) = commands::run_cli(&args) {
    eprintln!("Fehler: {err}");
    process::exit(1);
  }
}
