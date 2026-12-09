// Admin contact info shown at the bottom of every page.
// Change the values here only.
const ADMIN_EMAIL = "admin@steamlite.local";
const ADMIN_PHONE = "0935196548";

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <strong>Contact admin</strong>
        <span>
          Email: <a href={`mailto:${ADMIN_EMAIL}`}>{ADMIN_EMAIL}</a>
        </span>
        <span>
          Phone: <a href={`tel:${ADMIN_PHONE}`}>{ADMIN_PHONE}</a>
        </span>
      </div>
    </footer>
  );
}
