// Independent re-derivation of the Core asset-signer ("saddlebag") PDA.
// Two independent paths: raw web3.js findProgramAddressSync, and the SDK helper.
import { PublicKey } from '@solana/web3.js';
import { createUmi } from '@metaplex-foundation/umi-bundle-defaults';
import { findAssetSignerPda, MPL_CORE_PROGRAM_ID } from '@metaplex-foundation/mpl-core';
import { publicKey } from '@metaplex-foundation/umi';

const CORE = new PublicKey('CoREENxT6tW1HoK8ypY1SxRMZTcVPm7R94rH4PZNhX7d');

// raw path: seeds are ["mpl-core-execute", assetPubkey]
function deriveRaw(asset) {
  const [pda, bump] = PublicKey.findProgramAddressSync(
    [Buffer.from('mpl-core-execute'), new PublicKey(asset).toBuffer()],
    CORE,
  );
  return [pda.toBase58(), bump];
}

// sdk path
const umi = createUmi('http://localhost:8899'); // no RPC call made by a PDA derive
function deriveSdk(asset) {
  const pda = findAssetSignerPda(umi, { asset: publicKey(asset) });
  return [pda[0].toString(), pda[1]];
}

const cases = [
  // the three published pairs from the brief, as controls
  ['D415EnrWGPDVXep7g5uyzFXq7NCDr3HcWKzGvxt7GUsG', '8PB1g1Tykp3RTjpi7MLryuaNzM96Vjw6UiCNFyjrpapB', 'control 1'],
  ['5JXghon3H9vCqZL5XkLg5Gq1oGyxEQ87X8aRG8cBY4mz', '6kJQ4ZdhHnVoKMfQwZromYXBsQt3hnakhY26PhEwApmm', 'control 2'],
  ['Fde2bz1hhm5o3VLDRwbXebsnnM3dGUu5d5MEbrtgXQht', '7pdjWJuJtonfd3VB8MWosVT8nn5Va1C7jgMNg5ZL6p4a', 'control 3'],
  // the actual target
  ['6j2c2pfFCm74dBKP5bgbrw9ntNGyHJu1uuQawD5DRwJL', '67yrwwdQnWayCdjo2cwaC8AGTSYANTRtEUKE5Z7NtdPC', 'Bulltoshi #1094 (TARGET)'],
];

console.log('SDK MPL_CORE_PROGRAM_ID :', MPL_CORE_PROGRAM_ID.toString());
console.log('brief says              :', CORE.toBase58());
console.log('program id match        :', MPL_CORE_PROGRAM_ID.toString() === CORE.toBase58() ? 'YES' : 'NO -- STOP');
console.log();

let allOk = true;
for (const [asset, expected, label] of cases) {
  const [raw, rawBump] = deriveRaw(asset);
  const [sdk, sdkBump] = deriveSdk(asset);
  const ok = raw === expected && sdk === expected && rawBump === sdkBump;
  if (!ok) allOk = false;
  console.log(`${label}`);
  console.log(`  asset    ${asset}`);
  console.log(`  expected ${expected}`);
  console.log(`  raw      ${raw}  (bump ${rawBump})`);
  console.log(`  sdk      ${sdk}  (bump ${sdkBump})`);
  console.log(`  -> ${ok ? 'MATCH' : '*** MISMATCH ***'}`);
  console.log();
}
console.log(allOk ? 'ALL DERIVATIONS MATCH' : '*** AT LEAST ONE MISMATCH ***');
