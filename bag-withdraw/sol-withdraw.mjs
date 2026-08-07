// The SOL equivalent of withdraw.mjs, for comparison (your question 3).
//
// Same Core execute wrapper, different inner instruction. The structural
// difference is that SOL needs no token account at all: the bag PDA is a
// plain system-owned account with zero data, so it holds lamports directly
// and SystemProgram.transfer moves them with the PDA as `from`.
//
//   node sol-withdraw.mjs                    # simulate
//   node sol-withdraw.mjs --send             # send
//   node sol-withdraw.mjs --lamports 1000000 # partial; default is full drain

import fs from 'node:fs';
import bs58 from 'bs58';
import { Connection, PublicKey, SystemProgram, VersionedTransaction } from '@solana/web3.js';
import { createUmi } from '@metaplex-foundation/umi-bundle-defaults';
import {
  createSignerFromKeypair, signerIdentity, publicKey, transactionBuilder,
} from '@metaplex-foundation/umi';
import { fetchAsset, findAssetSignerPda, execute } from '@metaplex-foundation/mpl-core';

const ASSET = '6j2c2pfFCm74dBKP5bgbrw9ntNGyHJu1uuQawD5DRwJL';
const EXPECTED_OWNER = '9V4MkFPBjSVJyNNQgGvMn6orf3c4zWXJSrYPkuJaK1Dq';

const SEND = process.argv.includes('--send');
const LAMPORTS_ARG = (() => {
  const i = process.argv.indexOf('--lamports');
  return i !== -1 ? BigInt(process.argv[i + 1]) : null;
})();

const RPC_URL = process.env.RPC_URL;
if (!RPC_URL) { console.error('[ABORT] RPC_URL not set.'); process.exit(1); }

function loadSecretKey() {
  let raw = process.env.BURNER_SECRET_KEY;
  if (!raw && fs.existsSync('.burner.json')) raw = fs.readFileSync('.burner.json', 'utf8').trim();
  if (!raw) { console.error('[ABORT] No key found.'); process.exit(1); }
  raw = raw.trim();
  return raw.startsWith('[') ? Uint8Array.from(JSON.parse(raw)) : bs58.decode(raw);
}

const toUmiIx = (ix) => ({
  programId: publicKey(ix.programId.toBase58()),
  keys: ix.keys.map((k) => ({
    pubkey: publicKey(k.pubkey.toBase58()), isSigner: k.isSigner, isWritable: k.isWritable,
  })),
  data: new Uint8Array(ix.data),
});

const connection = new Connection(RPC_URL, 'confirmed');
const umi = createUmi(RPC_URL);
const signer = createSignerFromKeypair(umi, umi.eddsa.createKeypairFromSecretKey(loadSecretKey()));
umi.use(signerIdentity(signer));

const me = new PublicKey(signer.publicKey.toString());
if (me.toBase58() !== EXPECTED_OWNER) {
  console.error(`[ABORT] Loaded key ${me.toBase58()} != burner ${EXPECTED_OWNER}.`); process.exit(1);
}

const [bagPda] = findAssetSignerPda(umi, { asset: publicKey(ASSET) });
const bag = new PublicKey(bagPda.toString());

const asset = await fetchAsset(umi, publicKey(ASSET));
if (asset.owner.toString() !== me.toBase58()) {
  console.error(`[ABORT] Burner does not own the asset (owner ${asset.owner}).`); process.exit(1);
}
const collection = asset.updateAuthority.type === 'Collection'
  ? { publicKey: publicKey(asset.updateAuthority.address) } : undefined;

// The bag's SOL is just its lamport balance -- no ATA, no mint, no decimals.
const bagInfo = await connection.getAccountInfo(bag);
const bagLamports = BigInt(bagInfo?.lamports ?? 0);
console.log('bag           :', bag.toBase58());
console.log('bag owner prog:', bagInfo ? bagInfo.owner.toBase58() : '(uninitialized)');
console.log('bag data len  :', bagInfo?.data.length ?? 0);
console.log('bag lamports  :', bagLamports, `(${Number(bagLamports) / 1e9} SOL)`);

if (bagLamports === 0n) { console.error('[ABORT] Bag holds no SOL.'); process.exit(1); }

// A system-owned account with zero data has no rent-exempt floor to respect,
// so a full drain is legal; the account is simply reaped at zero.
const lamports = LAMPORTS_ARG ?? bagLamports;
if (lamports > bagLamports) { console.error('[ABORT] Requested more than balance.'); process.exit(1); }
console.log('withdrawing   :', lamports, 'lamports');

const transferIx = SystemProgram.transfer({
  fromPubkey: bag,   // authority and source are the same account here
  toPubkey: me,
  lamports,
});

const builder = transactionBuilder().add(
  execute(umi, {
    asset: { publicKey: publicKey(ASSET) },
    collection,
    instructions: [toUmiIx(transferIx)],
  }),
);

const blockhash = await umi.rpc.getLatestBlockhash();
const built = await builder.setFeePayer(signer).setBlockhash(blockhash).buildAndSign(umi);
const vtx = VersionedTransaction.deserialize(umi.transactions.serialize(built));

console.log('\n=== SIMULATION ===');
const sim = await connection.simulateTransaction(vtx, {
  sigVerify: false, replaceRecentBlockhash: true, commitment: 'confirmed',
});
console.log('err  :', JSON.stringify(sim.value.err));
console.log('CUs  :', sim.value.unitsConsumed);
(sim.value.logs ?? []).forEach((l) => console.log('   ', l));

if (sim.value.err) { console.error('\nSimulation FAILED. Not sending.'); process.exit(1); }
if (!SEND) { console.log('\nClean. Re-run with --send to broadcast.'); process.exit(0); }

const sig = await umi.rpc.sendTransaction(built, { commitment: 'confirmed' });
console.log('https://solscan.io/tx/' + bs58.encode(sig));
