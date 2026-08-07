// Withdraw an SPL token from a Metaplex Core asset-signer PDA ("saddlebag")
// back to the asset owner, via Core ExecuteV1.
//
// Simulates by default. Sends ONLY with --send.
//
//   node withdraw.mjs                 # steps 3-6: inspect + simulate
//   node withdraw.mjs --send          # step 7: simulate, then send if clean
//   node withdraw.mjs --mint <pubkey> # skip mint auto-detection
//
// Key is read from $BURNER_SECRET_KEY or ./.burner.json, never inline.

import fs from 'node:fs';
import bs58 from 'bs58';
import { Connection, PublicKey, VersionedTransaction } from '@solana/web3.js';
import {
  TOKEN_PROGRAM_ID,
  TOKEN_2022_PROGRAM_ID,
  ASSOCIATED_TOKEN_PROGRAM_ID,
  getAssociatedTokenAddressSync,
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction,
} from '@solana/spl-token';
import { createUmi } from '@metaplex-foundation/umi-bundle-defaults';
import {
  createSignerFromKeypair,
  signerIdentity,
  publicKey,
  transactionBuilder,
} from '@metaplex-foundation/umi';
import { fetchAsset, findAssetSignerPda, execute } from '@metaplex-foundation/mpl-core';

// ---------------------------------------------------------------- config

const ASSET = '6j2c2pfFCm74dBKP5bgbrw9ntNGyHJu1uuQawD5DRwJL'; // Bulltoshi #1094
const EXPECTED_BAG = '67yrwwdQnWayCdjo2cwaC8AGTSYANTRtEUKE5Z7NtdPC';
const EXPECTED_OWNER = '9V4MkFPBjSVJyNNQgGvMn6orf3c4zWXJSrYPkuJaK1Dq';

const SEND = process.argv.includes('--send');
const MINT_ARG = (() => {
  const i = process.argv.indexOf('--mint');
  return i !== -1 ? process.argv[i + 1] : null;
})();

const RPC_URL = process.env.RPC_URL;
if (!RPC_URL) die('RPC_URL is not set. Copy .env.example to .env and fill it in.');

function die(msg) {
  console.error(`\n[ABORT] ${msg}\n`);
  process.exit(1);
}

function loadSecretKey() {
  let raw = process.env.BURNER_SECRET_KEY;
  if (!raw && fs.existsSync('.burner.json')) raw = fs.readFileSync('.burner.json', 'utf8').trim();
  if (!raw) die('No key found. Set $BURNER_SECRET_KEY or create .burner.json (both gitignored).');
  raw = raw.trim();
  if (raw.startsWith('[')) return Uint8Array.from(JSON.parse(raw));
  return bs58.decode(raw); // Phantom-style base58
}

// web3.js TransactionInstruction -> umi Instruction
const toUmiIx = (ix) => ({
  programId: publicKey(ix.programId.toBase58()),
  keys: ix.keys.map((k) => ({
    pubkey: publicKey(k.pubkey.toBase58()),
    isSigner: k.isSigner,
    isWritable: k.isWritable,
  })),
  data: new Uint8Array(ix.data),
});

const fmt = (amount, decimals) => (Number(amount) / 10 ** decimals).toLocaleString(undefined, {
  maximumFractionDigits: decimals,
});

// ---------------------------------------------------------------- main

const connection = new Connection(RPC_URL, 'confirmed');
const umi = createUmi(RPC_URL);
const keypair = umi.eddsa.createKeypairFromSecretKey(loadSecretKey());
const signer = createSignerFromKeypair(umi, keypair);
umi.use(signerIdentity(signer));

const me = new PublicKey(signer.publicKey.toString());
console.log('signer (burner) :', me.toBase58());
if (me.toBase58() !== EXPECTED_OWNER) {
  die(`Loaded key is ${me.toBase58()}, expected burner ${EXPECTED_OWNER}. Wrong key file — stopping.`);
}

// -- step 2 (re-check): derive the bag ---------------------------------
const [bagPda] = findAssetSignerPda(umi, { asset: publicKey(ASSET) });
const bag = new PublicKey(bagPda.toString());
console.log('bag (derived)   :', bag.toBase58());
if (bag.toBase58() !== EXPECTED_BAG) die(`Derived bag != expected ${EXPECTED_BAG}.`);
console.log('                  matches expected bag ✓');

// -- step 3: fetch asset, confirm ownership, get collection -------------
const asset = await fetchAsset(umi, publicKey(ASSET));
console.log('\nasset owner     :', asset.owner.toString());
console.log('update auth     :', asset.updateAuthority.type, asset.updateAuthority.address ?? '');
if (asset.owner.toString() !== me.toBase58()) {
  die(`Burner does not own this asset (owner is ${asset.owner}). Core will reject execute.`);
}
console.log('                  burner owns the asset ✓');

const collection =
  asset.updateAuthority.type === 'Collection'
    ? { publicKey: publicKey(asset.updateAuthority.address) }
    : undefined;
console.log('collection      :', collection ? collection.publicKey.toString() : '(none)');

// Plugins can veto execute via external adapters (oracle / lifecycle hook).
// Core's built-in plugins all abstain on Execute, incl. FreezeDelegate.
const ext = asset.externalPluginAdapterList ?? {};
const extKinds = Object.entries(ext).filter(([, v]) => Array.isArray(v) && v.length);
if (extKinds.length) {
  console.log('external plugins:', extKinds.map(([k, v]) => `${k}(${v.length})`).join(', '),
    '<-- these CAN reject execute');
} else {
  console.log('external plugins: none ✓');
}

// -- step 4: find the bag's token account and read balance --------------
let mint, tokenProgram, bagAta, amountRaw, decimals;

if (MINT_ARG) {
  mint = new PublicKey(MINT_ARG);
  const mintInfo = await connection.getAccountInfo(mint);
  if (!mintInfo) die(`Mint ${mint.toBase58()} not found.`);
  tokenProgram = mintInfo.owner;
  bagAta = getAssociatedTokenAddressSync(mint, bag, true, tokenProgram);
  const bal = await connection.getTokenAccountBalance(bagAta).catch(() => null);
  if (!bal) die(`Bag has no token account for ${mint.toBase58()} at ${bagAta.toBase58()}.`);
  amountRaw = BigInt(bal.value.amount);
  decimals = bal.value.decimals;
} else {
  // Auto-detect: list every token account the bag owns, under both programs.
  const found = [];
  for (const prog of [TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID]) {
    const res = await connection.getParsedTokenAccountsByOwner(bag, { programId: prog });
    for (const { pubkey, account } of res.value) {
      const info = account.data.parsed.info;
      found.push({
        ata: pubkey,
        mint: new PublicKey(info.mint),
        tokenProgram: prog,
        amountRaw: BigInt(info.tokenAmount.amount),
        decimals: info.tokenAmount.decimals,
        ui: info.tokenAmount.uiAmountString,
      });
    }
  }
  console.log(`\ntoken accounts in the bag: ${found.length}`);
  found.forEach((f) => console.log(`  ${f.ui.padStart(20)}  mint ${f.mint.toBase58()}  ata ${f.ata.toBase58()}`));

  const funded = found.filter((f) => f.amountRaw > 0n);
  if (funded.length === 0) die('Bag holds no non-zero token accounts. Nothing to withdraw.');
  if (funded.length > 1) die('Bag holds more than one funded token account. Re-run with --mint <pubkey>.');
  ({ mint, tokenProgram, amountRaw, decimals } = funded[0]);
  bagAta = funded[0].ata;
}

console.log('\nmint            :', mint.toBase58());
console.log('token program   :', tokenProgram.equals(TOKEN_2022_PROGRAM_ID) ? 'Token-2022' : 'Token');
console.log('bag ATA         :', bagAta.toBase58());
console.log('balance         :', fmt(amountRaw, decimals), `(raw ${amountRaw}, ${decimals} dp)`);

// -- step 5: build ATA-create (if needed) + execute-wrapped transfer ----
const myAta = getAssociatedTokenAddressSync(mint, me, false, tokenProgram);
const myAtaInfo = await connection.getAccountInfo(myAta);
console.log('my ATA          :', myAta.toBase58(), myAtaInfo ? '(exists)' : '(will be created)');

let builder = transactionBuilder();

if (!myAtaInfo) {
  // Plain top-level instruction, paid for by the burner. Not wrapped in execute.
  builder = builder.add({
    instruction: toUmiIx(
      createAssociatedTokenAccountIdempotentInstruction(me, myAta, me, mint, tokenProgram, ASSOCIATED_TOKEN_PROGRAM_ID),
    ),
    signers: [signer],
    bytesCreatedOnChain: 170,
  });
}

// The transfer itself: authority is the bag PDA. Core signs for it in the CPI.
const transferIx = createTransferCheckedInstruction(
  bagAta,       // source
  mint,
  myAta,        // destination
  bag,          // authority == the asset signer PDA
  amountRaw,    // full balance
  decimals,
  [],
  tokenProgram,
);

builder = builder.add(
  execute(umi, {
    asset: { publicKey: publicKey(ASSET) },
    collection,
    instructions: [toUmiIx(transferIx)],
  }),
);

// -- step 6: simulate ---------------------------------------------------
const blockhash = await umi.rpc.getLatestBlockhash();
const built = await builder.setFeePayer(signer).setBlockhash(blockhash).buildAndSign(umi);
const vtx = VersionedTransaction.deserialize(umi.transactions.serialize(built));

console.log('\n=== SIMULATION ===');
const sim = await connection.simulateTransaction(vtx, {
  sigVerify: false,
  replaceRecentBlockhash: true,
  commitment: 'confirmed',
});
console.log('err   :', JSON.stringify(sim.value.err));
console.log('CUs   :', sim.value.unitsConsumed);
console.log('logs  :');
(sim.value.logs ?? []).forEach((l) => console.log('   ', l));

if (sim.value.err) {
  console.error('\nSimulation FAILED. Not sending. See logs above for the originating program.');
  process.exit(1);
}
console.log('\nSimulation clean.');

// -- step 7: send -------------------------------------------------------
if (!SEND) {
  console.log('Dry run only. Re-run with --send to broadcast.');
  process.exit(0);
}

const sig = await umi.rpc.sendTransaction(built, { commitment: 'confirmed' });
const sigStr = bs58.encode(sig);
console.log('\nsent:', sigStr);
console.log('https://solscan.io/tx/' + sigStr);
await umi.rpc.confirmTransaction(sig, { strategy: { type: 'blockhash', ...blockhash } });
console.log('confirmed ✓');
