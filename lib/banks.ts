/** `code` is the short code banks and Mono use. `nip` is the longer one that transfers between banks use, and some services answer with that. */
export type Bank = { name: string; code: string; nip?: string; also?: string };

/** The banks most people use come first. The rest follow the alphabet. */
export const popularBanks = 8;
export const banks: Bank[] = [
  { name: "Access Bank", code: "044", nip: "000014", also: "diamond" },
  { name: "First Bank", code: "011", nip: "000016", also: "fbn first bank of nigeria" },
  { name: "GTBank", code: "058", nip: "000013", also: "guaranty trust gtb gtco" },
  { name: "Moniepoint", code: "50515", nip: "090405", also: "teamapt" },
  { name: "OPay", code: "999992", nip: "100004", also: "paycom" },
  { name: "PalmPay", code: "999991", nip: "100033" },
  { name: "UBA", code: "033", nip: "000004", also: "united bank for africa" },
  { name: "Zenith Bank", code: "057", nip: "000015" },
  { name: "9 Payment Service Bank", code: "120001", also: "9psb 9mobile" },
  { name: "ALAT by Wema", code: "035", nip: "000017", also: "wema" },
  { name: "Alternative Bank", code: "000304", nip: "000037" },
  { name: "Carbon", code: "565", nip: "100026" },
  { name: "Citibank Nigeria", code: "023", nip: "000009" },
  { name: "Coronation Merchant Bank", code: "559", nip: "060001" },
  { name: "Ecobank", code: "050", nip: "000010" },
  { name: "FairMoney", code: "51318", nip: "090551" },
  { name: "FCMB", code: "214", nip: "000003", also: "first city monument bank" },
  { name: "Fidelity Bank", code: "070", nip: "000007" },
  { name: "FSDH Merchant Bank", code: "501", nip: "400001" },
  { name: "Globus Bank", code: "00103", nip: "000027" },
  { name: "GoMoney", code: "100022", also: "sterling" },
  { name: "Greenwich Merchant Bank", code: "562", nip: "060004" },
  { name: "HopePSB", code: "120002" },
  { name: "Jaiz Bank", code: "301", nip: "000006" },
  { name: "Keystone Bank", code: "082", nip: "000002" },
  { name: "Kuda", code: "50211", nip: "090267" },
  { name: "Lotus Bank", code: "303", nip: "000029" },
  { name: "MoMo PSB", code: "120003", also: "mtn" },
  { name: "Optimus Bank", code: "107", nip: "000036" },
  { name: "Paga", code: "100002" },
  { name: "Parallex Bank", code: "104", nip: "000030" },
  { name: "Polaris Bank", code: "076", nip: "000008", also: "skye" },
  { name: "PremiumTrust Bank", code: "105", nip: "000031" },
  { name: "Providus Bank", code: "101", nip: "000023" },
  { name: "Rand Merchant Bank", code: "502", nip: "000024", also: "rmb" },
  { name: "Rubies", code: "125", nip: "090175" },
  { name: "Safe Haven", code: "51113", nip: "090286" },
  { name: "Signature Bank", code: "106", nip: "000034" },
  { name: "Smartcash PSB", code: "120004", also: "airtel" },
  { name: "Sparkle", code: "51310", nip: "090325" },
  { name: "Stanbic IBTC Bank", code: "221", nip: "000012" },
  { name: "Standard Chartered Bank", code: "068", nip: "000021" },
  { name: "Sterling Bank", code: "232", nip: "000001" },
  { name: "SunTrust Bank", code: "100", nip: "000022" },
  { name: "TAJBank", code: "302", nip: "000026" },
  { name: "Titan Trust Bank", code: "102", nip: "000025" },
  { name: "Union Bank", code: "032", nip: "000018" },
  { name: "Unity Bank", code: "215", nip: "000011" },
  { name: "VFD Microfinance Bank", code: "566", nip: "090110", also: "vbank v bank" },
  { name: "Wema Bank", code: "035", nip: "000017", also: "alat" },
];

/** Banks whose name, or another name people know them by, holds every word typed. */
export function findBanks(typed: string) {
  const words = typed.toLowerCase().split(/\s+/).filter(Boolean);
  return banks.filter(({ name, also = "" }) => words.every((word) => `${name} ${also}`.toLowerCase().includes(word)));
}

/** Whether two codes stand for the same bank. */
export const sameBank = (one: string, other: string) => one === other || banks.some(({ code, nip }) => [code, nip].includes(one) && [code, nip].includes(other));
