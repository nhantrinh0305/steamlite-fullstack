import React, { useEffect, useMemo, useState } from "react";

export interface QRCodePaymentProps {
  isOpen: boolean;
  paymentMethod: string;
  totalAmount: number;
  paymentDetails: {
    phone: string;
    bankName: string;
    accountName: string;
  };
  processing?: boolean;
  onClose: () => void;
  onConfirmSuccess: (qrVerificationCode: string) => void;
}

function generateRandomPaymentCode(method: string): string {
  const prefix = method === "MOMO" ? "SL-MOMO" : "SL-BANK";
  const randomDigits = Math.floor(100000 + Math.random() * 900000);
  return `${prefix}-${randomDigits}`;
}

function buildQrMatrix(seedText: string): boolean[][] {
  const size = 21;
  const grid: boolean[][] = Array.from({ length: size }, () =>
    Array(size).fill(false)
  );

  let hash = 0;
  for (let i = 0; i < seedText.length; i++) {
    hash = (hash * 31 + seedText.charCodeAt(i)) >>> 0;
  }

  const isFinderArea = (r: number, c: number) =>
    (r < 8 && c < 8) || (r < 8 && c >= 13) || (r >= 13 && c < 8);

  const drawFinder = (startR: number, startC: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[startR + r][startC + c] = isBorder || isCenter;
      }
    }
  };

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (isFinderArea(r, c)) continue;
      if (r === 6 || c === 6) {
        grid[r][c] = (r + c) % 2 === 0;
      } else {
        const val = (hash ^ (r * 73 + c * 137 + r * c * 19)) >>> 0;
        grid[r][c] = val % 3 !== 0;
      }
    }
  }

  drawFinder(0, 0);
  drawFinder(0, 14);
  drawFinder(14, 0);

  return grid;
}

export const QRCodePayment: React.FC<QRCodePaymentProps> = ({
  isOpen,
  paymentMethod,
  totalAmount,
  paymentDetails,
  processing = false,
  onClose,
  onConfirmSuccess,
}) => {
  const [qrCodeText, setQrCodeText] = useState<string>(() =>
    generateRandomPaymentCode(paymentMethod)
  );
  const [userInputCode, setUserInputCode] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [copied, setCopied] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      setQrCodeText(generateRandomPaymentCode(paymentMethod));
      setUserInputCode("");
      setError("");
      setCopied(false);
    }
  }, [isOpen, paymentMethod]);

  const qrMatrix = useMemo(() => buildQrMatrix(qrCodeText), [qrCodeText]);

  if (!isOpen) return null;

  const isMomo = paymentMethod === "MOMO";
  const accentColor = isMomo ? "#d82d8b" : "#3b82f6";
  const methodLabel = isMomo ? "MoMo QR Payment" : "Bank Transfer QR Payment";
  const accountSummary = isMomo
    ? `MoMo wallet: ${paymentDetails.phone}`
    : `${paymentDetails.bankName} - ${paymentDetails.accountName}`;

  const handleRegenerate = () => {
    setQrCodeText(generateRandomPaymentCode(paymentMethod));
    setUserInputCode("");
    setError("");
    setCopied(false);
  };

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(qrCodeText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleVerifySubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!userInputCode.trim()) {
      setError("Please enter the QR code shown above to confirm payment.");
      return;
    }
    if (userInputCode.trim().toUpperCase() !== qrCodeText.toUpperCase()) {
      setError("The entered QR code does not match. Please check and try again.");
      return;
    }
    setError("");
    onConfirmSuccess(qrCodeText);
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(6, 11, 25, 0.82)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 1000,
        padding: "16px",
      }}
    >
      <div
        className="panel"
        style={{
          width: "100%",
          maxWidth: "460px",
          border: `1px solid ${accentColor}`,
          boxShadow: "0 20px 50px rgba(0, 0, 0, 0.65)",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "8px",
          }}
        >
          <span
            style={{
              fontSize: "12px",
              fontWeight: 700,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: accentColor,
            }}
          >
            {methodLabel}
          </span>
          <button
            type="button"
            onClick={onClose}
            disabled={processing}
            style={{
              background: "transparent",
              border: "none",
              color: "#94a3b8",
              fontSize: "18px",
              cursor: "pointer",
            }}
          >
            ✕
          </button>
        </div>

        <h3 style={{ margin: "0 0 6px" }}>Scan & Enter QR Payment Code</h3>
        <p className="muted" style={{ margin: "0 0 16px", fontSize: "13px" }}>
          Total amount: <strong>${totalAmount.toFixed(2)}</strong> • {accountSummary}
        </p>

        <div
          style={{
            backgroundColor: "#ffffff",
            padding: "14px",
            borderRadius: "10px",
            width: "fit-content",
            margin: "0 auto 14px",
          }}
        >
          <svg
            width="176"
            height="176"
            viewBox="0 0 21 21"
            shapeRendering="crispEdges"
            aria-label="Random Payment QR Code"
          >
            <rect width="21" height="21" fill="#ffffff" />
            {qrMatrix.map((row, rIdx) =>
              row.map((cell, cIdx) =>
                cell ? (
                  <rect
                    key={`${rIdx}-${cIdx}`}
                    x={cIdx}
                    y={rIdx}
                    width="1"
                    height="1"
                    fill="#0f172a"
                  />
                ) : null
              )
            )}
          </svg>
        </div>

        <div
          style={{
            backgroundColor: "rgba(15, 23, 42, 0.75)",
            border: "1px dashed rgba(148, 163, 184, 0.35)",
            borderRadius: "8px",
            padding: "10px 12px",
            marginBottom: "14px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "8px",
          }}
        >
          <div>
            <div className="muted" style={{ fontSize: "11px" }}>
              Random QR code (enter below):
            </div>
            <div
              style={{
                fontFamily: "monospace",
                fontSize: "16px",
                fontWeight: 700,
                color: "#38bdf8",
                letterSpacing: "0.05em",
              }}
            >
              {qrCodeText}
            </div>
          </div>

          <div style={{ display: "flex", gap: "6px" }}>
            <button
              type="button"
              className="button button-secondary"
              onClick={handleCopyCode}
              disabled={processing}
              style={{ padding: "6px 10px", fontSize: "12px" }}
            >
              {copied ? "Copied" : "Copy"}
            </button>
            <button
              type="button"
              className="button button-secondary"
              onClick={handleRegenerate}
              disabled={processing}
              style={{ padding: "6px 10px", fontSize: "12px" }}
            >
              New QR
            </button>
          </div>
        </div>

        <form onSubmit={handleVerifySubmit}>
          <label style={{ display: "block", marginBottom: "10px" }}>
            Enter QR verification code
            <input
              type="text"
              value={userInputCode}
              onChange={(event) => setUserInputCode(event.target.value)}
              placeholder={`e.g. ${qrCodeText}`}
              disabled={processing}
            />
          </label>

          {error && (
            <div className="status-banner status-error" style={{ marginBottom: "12px" }}>
              {error}
            </div>
          )}

          <div className="actions-row" style={{ justifyContent: "flex-end" }}>
            <button
              type="button"
              className="button button-secondary"
              onClick={onClose}
              disabled={processing}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="button button-primary"
              disabled={processing}
              style={{ backgroundColor: accentColor, borderColor: accentColor }}
            >
              {processing ? "Processing payment..." : "Confirm & Complete Purchase"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};