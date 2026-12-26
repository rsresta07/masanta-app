/** Made up, in the wording banks and wallets use. Never put a real message here. */
import assert from "node:assert/strict";
import test from "node:test";
import { readPayment } from "../src/core/payment";

const READS: [text: string, amount: number | null, direction: string, name: string][] = [
  ["Dear Customer, your A/C ###12 has been debited by NPR 1,500.00 on 25/12/2026. Avl Bal: NPR 40,000.10", 1500, "out", ""],
  ["Your a/c 001XX99 is credited with Rs. 25,000 on 01-12-2026 by SALARY. Balance Rs.31,250.75", 25000, "in", "SALARY"],
  ["NPR 2,000.00 withdrawn from AC 12## at ATM Baneshwor on 2026-12-01. Bal NPR 500", 2000, "out", "ATM Baneshwor"],
  ["Rs. 350 paid to Himal Mart Pvt. Ltd. successfully. Ref 88123", 350, "out", "Himal Mart Pvt. Ltd."],
  ["You have successfully sent Rs 1,200.50 to Sita Example on 12 Dec.", 1200.5, "out", "Sita Example"],
  ["Ram Example has sent you Rs. 500.", 500, "in", "Ram Example"],
  ["You have received NPR 750 from Hari Example via eSewa.", 750, "in", "Hari Example"],
  ["Payment of NPR 999 to Netflix was successful.", 999, "out", "Netflix"],
  ["Rs. 100 paid for Mobile Topup. You got Rs. 2 cashback.", 100, "out", "Mobile Topup"],
  ["Your account was debited NPR 5,000 and credited to Gita Example. Charge NPR 10.", 5000, "out", "Gita Example"],
  ["Rs. 300 has been refunded to your wallet from Daraz.", 300, "in", "Daraz"],
  ["NPR 1000 deposited in your account 12##34.", 1000, "in", ""],
  ["NPR500 spent at Bhatbhateni", 500, "out", "Bhatbhateni"],
  ["Balance loaded\nRs. 1000 loaded to your wallet.", 1000, "in", ""],
  ["रु. 250 paid to Momo Ghar", 250, "out", "Momo Ghar"],
  ["Dear Customer, Your #12340001 has been credited by NPR 25,000.00 on 26/12/26. Remarks:CIPS//ACCOUNTFT:Hari Example/Sal\n-Laxmi Sunrise", 25000, "in", "Hari Example"],
  ["Dear Customer, Your #12340001 has been debited by NPR 640.00 on 26/12/26. Remarks:QR123/45\n-Laxmi Sunrise", 640, "out", ""],
  ["Rs. 400 sent to Asha. Rs. 900 sent to Bina.", null, "out", ""], // two payments: never guess
];
test("amount, direction and name are read from the usual wordings", () => {
  for (const [text, amount, direction, name] of READS) assert.deepEqual(readPayment(text), { amount, direction, name }, text);
});

test("codes, failed payments, offers and chatter are not payments", () => {
  for (const text of [
    "Your OTP is 482913 for a transaction of NPR 500. Do not share it.",
    "Transaction of Rs. 500 failed due to insufficient balance.",
    "Get up to Rs. 100 off on your next movie!",
    "Your balance is NPR 5,000.",
    "Lunch at 1?",
    "",
  ]) assert.equal(readPayment(text), null, text);
});
