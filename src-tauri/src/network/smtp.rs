use lettre::message::{header::ContentType, Attachment, MultiPart, SinglePart};
use lettre::transport::smtp::authentication::Credentials;
use lettre::{AsyncSmtpTransport, AsyncTransport, Message, Tokio1Executor};
use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EmailAttachmentInput {
  pub filename: String,
  pub content_type: String,
  pub bytes: Vec<u8>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SmtpEmailRequest {
  pub host: String,
  pub port: u16,
  pub username: String,
  pub password: String,
  pub from: String,
  pub to: String,
  pub subject: String,
  pub html: Option<String>,
  pub text: Option<String>,
  pub attachments: Option<Vec<EmailAttachmentInput>>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SmtpEmailResult {
  pub success: bool,
  pub message: String,
}

#[tauri::command]
pub async fn send_local_smtp_email(request: SmtpEmailRequest) -> Result<SmtpEmailResult, String> {
  let from_addr = request
    .from
    .parse()
    .map_err(|e| format!("Ungültige Absender-Adresse: {e}"))?;
  let to_addr = request
    .to
    .parse()
    .map_err(|e| format!("Ungültige Empfänger-Adresse: {e}"))?;

  let builder = Message::builder()
    .from(from_addr)
    .to(to_addr)
    .subject(&request.subject);

  let html_body = request.html.unwrap_or_default();
  let text_body = request.text.unwrap_or_default();

  let mut multipart = MultiPart::mixed().singlepart(
    if !html_body.is_empty() {
      SinglePart::builder()
        .header(ContentType::TEXT_HTML)
        .body(html_body)
    } else {
      SinglePart::builder()
        .header(ContentType::TEXT_PLAIN)
        .body(text_body)
    },
  );

  if let Some(attachments) = request.attachments {
    for att in attachments {
      let ct: ContentType = att
        .content_type
        .parse()
        .unwrap_or(ContentType::parse("application/octet-stream").unwrap());
      multipart = multipart.singlepart(Attachment::new(att.filename).body(att.bytes, ct));
    }
  }

  let email = builder
    .multipart(multipart)
    .map_err(|e| format!("Fehler beim Erstellen der E-Mail: {e}"))?;

  let creds = Credentials::new(request.username.clone(), request.password.clone());

  let mailer: AsyncSmtpTransport<Tokio1Executor> = if request.port == 465 {
    AsyncSmtpTransport::<Tokio1Executor>::relay(&request.host)
      .map_err(|e| format!("SMTP-Relay-Fehler: {e}"))?
      .port(request.port)
      .credentials(creds)
      .build()
  } else {
    AsyncSmtpTransport::<Tokio1Executor>::starttls_relay(&request.host)
      .map_err(|e| format!("SMTP-STARTTLS-Fehler: {e}"))?
      .port(request.port)
      .credentials(creds)
      .build()
  };

  mailer
    .send(email)
    .await
    .map_err(|e| format!("SMTP-Versand fehlgeschlagen: {e}"))?;

  Ok(SmtpEmailResult {
    success: true,
    message: format!("E-Mail erfolgreich an {} gesendet.", request.to),
  })
}
