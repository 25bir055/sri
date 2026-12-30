import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

const env = process.env;

function tokenSecret() {
  return env.DELIVERY_TOKEN_SECRET || env.SUPABASE_SERVICE_ROLE_KEY || "dev-token-secret";
}

function otpSecret() {
  return env.DELIVERY_OTP_SECRET || env.SUPABASE_SERVICE_ROLE_KEY || "dev-otp-secret";
}

export function generateOpaqueToken(): { token: string; tokenHash: string } {
  const token = randomBytes(24).toString("base64url");
  const tokenHash = hashDeliveryToken(token);
  return { token, tokenHash };
}

export function hashDeliveryToken(token: string): string {
  return createHmac("sha256", tokenSecret()).update(token).digest("hex");
}

export function generateDeliveryOtp(shipmentId: string): { otp: string; otpHash: string } {
  const otp = String(randomInt(100000, 1000000));
  const otpHash = hashDeliveryOtp(shipmentId, otp);
  return { otp, otpHash };
}

export function hashDeliveryOtp(shipmentId: string, otp: string): string {
  return createHmac("sha256", otpSecret()).update(`${shipmentId}:${otp}`).digest("hex");
}

export function verifyOtpDigest(shipmentId: string, candidateOtp: string, storedHash: string): boolean {
  if (!/^\d{6}$/.test(candidateOtp) || !storedHash) return false;
  const candidateHash = hashDeliveryOtp(shipmentId, candidateOtp);
  const a = Buffer.from(candidateHash, "hex");
  const b = Buffer.from(storedHash, "hex");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
