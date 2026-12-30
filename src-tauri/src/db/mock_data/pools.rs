use rand::rngs::StdRng;
use rand::Rng;
use serde::{Deserialize, Serialize};

#[derive(Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct MockFieldSpec {
  pub name: String,
  #[serde(rename = "type")]
  pub field_type: String,
  pub length: Option<usize>,
  pub is_auto_increment: Option<bool>,
  pub renderer_type: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MockDataGenerationResult {
  pub success: bool,
  pub rows_generated: usize,
  pub duration_ms: u128,
  pub output: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MockSeedResult {
  pub success: bool,
  pub rows_inserted: usize,
  pub duration_ms: u128,
  pub sqlite_path: String,
}

pub(super) const FIRST_NAMES_DE: &[&str] = &[
  "Anna", "Lukas", "Sophie", "Maximilian", "Hannah", "Leon", "Mia", "Paul", "Emma", "Jonas",
  "Lena", "Felix", "Marie", "Tim", "Laura", "Niklas", "Julia", "David", "Sarah", "Tobias",
];
pub(super) const FIRST_NAMES_EN: &[&str] = &[
  "Olivia", "Liam", "Emma", "Noah", "Charlotte", "Oliver", "Amelia", "Elijah", "Sophia", "James",
  "Isabella", "Lucas", "Mia", "Henry", "Evelyn", "Alexander", "Harper", "Benjamin", "Grace", "Daniel",
];
pub(super) const LAST_NAMES_DE: &[&str] = &[
  "Müller", "Schmidt", "Schneider", "Fischer", "Weber", "Meyer", "Wagner", "Becker", "Schulz", "Hoffmann",
  "Gruber", "Huber", "Bauer", "Steiner", "Moser", "Hofer", "Leitner", "Berger", "Fuchs", "Eder",
];
pub(super) const LAST_NAMES_EN: &[&str] = &[
  "Smith", "Johnson", "Williams", "Brown", "Jones", "Garcia", "Miller", "Davis", "Rodriguez", "Martinez",
  "Wilson", "Anderson", "Taylor", "Thomas", "Moore", "Jackson", "Martin", "Lee", "Clark", "Lewis",
];
pub(super) const STREETS_DE: &[&str] = &[
  "Hauptstraße", "Bahnhofstraße", "Gartenweg", "Ringstraße", "Lindenallee", "Mozartgasse", "Bergstraße", "Parkweg",
];
pub(super) const STREETS_EN: &[&str] = &[
  "Main Street", "Oak Avenue", "Maple Road", "Park Lane", "Cedar Drive", "Elm Street", "Sunset Blvd", "River Road",
];
pub(super) const CITIES_DE: &[&str] = &[
  "Wien", "Graz", "Linz", "Salzburg", "Innsbruck", "München", "Berlin", "Hamburg", "Zürich", "Basel",
];
pub(super) const CITIES_EN: &[&str] = &[
  "London", "New York", "Austin", "Seattle", "Toronto", "Dublin", "Sydney", "Boston", "Denver", "Chicago",
];
pub(super) const COMPANIES: &[&str] = &[
  "AlpenTech GmbH", "Nordic Data Systems", "BFI Solutions", "Aurelia Software", "Helios Analytics",
  "Veritas Consulting", "NovaCraft AG", "Meridian Cloud", "Vektor Labs", "PrimeCore Services",
];
pub(super) const COUNTRIES_DE: &[&str] = &["Österreich", "Deutschland", "Schweiz", "Italien", "Frankreich", "Niederlande"];
pub(super) const COUNTRIES_EN: &[&str] = &["Austria", "Germany", "Switzerland", "United Kingdom", "United States", "Canada"];
pub(super) const COUNTRY_CODES: &[&str] = &["AT", "DE", "CH", "US", "GB", "FR", "ES", "IT", "NL", "BE"];
pub(super) const STATUSES_DE: &[&str] = &["Aktiv", "Offen", "Bezahlt", "In Prüfung", "Abgeschlossen"];
pub(super) const STATUSES_EN: &[&str] = &["Active", "Open", "Paid", "Pending", "Completed"];
pub(super) const WORDS: &[&str] = &[
  "Projekt", "Bericht", "Kunde", "Auftrag", "Modul", "Analyse", "System", "Daten", "Service", "Status",
  "Standard", "Premium", "Basis", "Digital", "Intern", "Extern", "Archiv", "Aktuell",
];

pub(super) fn pick<'a>(rng: &mut StdRng, list: &'a [&'a str]) -> &'a str {
  list[rng.gen_range(0..list.len())]
}

pub(super) fn sanitize_ident(name: &str) -> String {
  let cleaned: String = name
    .chars()
    .map(|c| if c.is_ascii_alphanumeric() || c == '_' { c } else { '_' })
    .collect();
  if cleaned.is_empty() {
    "table_data".to_string()
  } else {
    cleaned
  }
}
