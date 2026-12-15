// Sealed-trial packaging shared by generator, verifier, and miner.
// Trial 1 is public. Trial i>1 (i is the 0-based trial index, so trial 2 uses
// i=1) is AES-256-CBC encrypted with key = SHA256(previous answer),
// IV = first 16 bytes of SHA256("<tokenId>|iv|<i>") with i 0-based.
// Final answer bytes = UTF-8 of SHA256 hex of "<tokenId>|<ans1>|<ans2>|...".
// Onchain answer hash = keccak256(abi.encode(tokenId, answerBytes)).
const crypto = require("crypto");
const { ethers } = require("ethers");

const sha256 = (s) => crypto.createHash("sha256").update(s).digest();
const sha256hex = (s) => crypto.createHash("sha256").update(s).digest("hex");

function sealTrial(tokenId, trialIndex, prevAnswer, trialObj) {
  const key = sha256(prevAnswer);
  const iv = sha256(`${tokenId}|iv|${trialIndex}`).subarray(0, 16);
  const cipher = crypto.createCipheriv("aes-256-cbc", key, iv);
  const plain = JSON.stringify({ kind: trialObj.kind, difficulty: trialObj.difficulty, theme: trialObj.theme, format: trialObj.format, prompt: trialObj.prompt, data: trialObj.data });
  return Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]).toString("base64");
}

function unsealTrial(tokenId, trialIndex, prevAnswer, sealedB64) {
  const key = sha256(prevAnswer);
  const iv = sha256(`${tokenId}|iv|${trialIndex}`).subarray(0, 16);
  const decipher = crypto.createDecipheriv("aes-256-cbc", key, iv);
  const plain = Buffer.concat([decipher.update(Buffer.from(sealedB64, "base64")), decipher.final()]).toString("utf8");
  return JSON.parse(plain);
}

function finalAnswerHex(tokenId, answers) {
  return sha256hex(`${tokenId}|${answers.join("|")}`);
}

function answerHash(tokenId, answers) {
  const answerBytes = ethers.toUtf8Bytes(finalAnswerHex(tokenId, answers));
  const encoded = ethers.AbiCoder.defaultAbiCoder().encode(["uint256", "bytes"], [tokenId, answerBytes]);
  return ethers.keccak256(encoded);
}

function commitmentFor(wallet, tokenId, answers, saltHex) {
  const answerBytes = ethers.toUtf8Bytes(finalAnswerHex(tokenId, answers));
  const encoded = ethers.AbiCoder.defaultAbiCoder().encode(
    ["address", "uint256", "bytes", "bytes32"], [wallet, tokenId, answerBytes, saltHex]);
  return ethers.keccak256(encoded);
}

module.exports = { sealTrial, unsealTrial, finalAnswerHex, answerHash, commitmentFor, sha256hex };
