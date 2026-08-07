// End-to-end proof that Core ExecuteV1 can move an SPL token OUT of an asset
// signer PDA, run against the real compiled mpl-core program in LiteSVM.
//
// This mirrors withdraw.mjs exactly: same execute() helper, same
// TransferChecked with the bag PDA as authority. The only differences are a
// local mint and a freshly created asset instead of Bulltoshi #1094.
//
//   node litesvm-test.mjs <path-to-mpl_core_program.so>

import { LiteSVM } from 'litesvm';
import {
  Keypair, PublicKey, SystemProgram, Transaction, VersionedTransaction,
  TransactionMessage,
} from '@solana/web3.js';
import {
  TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID, MINT_SIZE,
  createInitializeMint2Instruction, createAssociatedTokenAccountInstruction,
  createMintToInstruction, createTransferCheckedInstruction,
  getAssociatedTokenAddressSync, AccountLayout,
} from '@solana/spl-token';
import { createUmi } from '@metaplex-foundation/umi-bundle-defaults';
import {
  createSignerFromKeypair, signerIdentity, publicKey, transactionBuilder,
  generateSigner,
} from '@metaplex-foundation/umi';
import { create, findAssetSignerPda, execute } from '@metaplex-foundation/mpl-core';

const SO = process.argv[2];
if (!SO) { console.error('usage: node litesvm-test.mjs <mpl_core_program.so>'); process.exit(1); }

const CORE = new PublicKey('CoREENxT6tW1HoK8ypY1SxRMZTcVPm7R94rH4PZNhX7d');

const svm = new LiteSVM();
svm.addProgramFromFile(CORE.toBase58(), SO);

// ---- actors ----------------------------------------------------------
const payerKp = Keypair.generate();               // stands in for the burner
svm.airdrop(payerKp.publicKey.toBase58(), 10_000_000_000n);

const umi = createUmi('http://127.0.0.1:1');      // no RPC calls are made
const umiPayer = createSignerFromKeypair(
  umi, umi.eddsa.createKeypairFromSecretKey(payerKp.secretKey),
);
umi.use(signerIdentity(umiPayer));

// web3.js VersionedTransaction -> the @solana/kit shape litesvm wants
const toKitTx = (vtx) => ({
  messageBytes: vtx.message.serialize(),
  signatures: Object.fromEntries(
    vtx.message.staticAccountKeys
      .slice(0, vtx.message.header.numRequiredSignatures)
      .map((k, i) => [k.toBase58(), vtx.signatures[i]]),
  ),
});

function sendWeb3(ixs, signers) {
  const msg = new TransactionMessage({
    payerKey: payerKp.publicKey,
    recentBlockhash: svm.latestBlockhash(),
    instructions: ixs,
  }).compileToV0Message();
  const vtx = new VersionedTransaction(msg);
  vtx.sign(signers);
  const res = svm.sendTransaction(toKitTx(vtx));
  svm.expireBlockhash();
  return res;
}

function isFailure(res) {
  return typeof res?.err === 'function' || res?.constructor?.name === 'FailedTransactionMetadata';
}
function showLogs(res, label) {
  console.log(`\n--- ${label} logs ---`);
  const meta = typeof res.meta === 'function' ? res.meta() : res;
  try { (meta.logs() ?? []).forEach((l) => console.log('   ', l)); } catch { console.log('    (no logs)'); }
}

// ---- 1. create a Core asset owned by the payer ------------------------
const assetSigner = generateSigner(umi);
let builder = create(umi, {
  asset: assetSigner,
  name: 'Test Bull',
  uri: 'https://example.com/t.json',
  owner: publicKey(payerKp.publicKey.toBase58()),
});
let built = await builder
  .setFeePayer(umiPayer)
  .setBlockhash(svm.latestBlockhash())
  .buildAndSign(umi);
let res = svm.sendTransaction(toKitTx(VersionedTransaction.deserialize(umi.transactions.serialize(built))));
svm.expireBlockhash();
if (isFailure(res)) { showLogs(res, 'create asset FAILED'); process.exit(1); }

const asset = new PublicKey(assetSigner.publicKey.toString());
const [bagPda] = findAssetSignerPda(umi, { asset: assetSigner.publicKey });
const bag = new PublicKey(bagPda.toString());
console.log('asset          :', asset.toBase58());
console.log('bag (PDA)      :', bag.toBase58());

// ---- 2. mint + fund the BAG's ATA ------------------------------------
const mintKp = Keypair.generate();
const DECIMALS = 4;
const AMOUNT = 55_629n; // 5.5629 at 4dp, matching the real balance shape

const bagAta = getAssociatedTokenAddressSync(mintKp.publicKey, bag, true, TOKEN_PROGRAM_ID);
res = sendWeb3([
  SystemProgram.createAccount({
    fromPubkey: payerKp.publicKey, newAccountPubkey: mintKp.publicKey,
    space: MINT_SIZE, lamports: 10_000_000, programId: TOKEN_PROGRAM_ID,
  }),
  createInitializeMint2Instruction(mintKp.publicKey, DECIMALS, payerKp.publicKey, null, TOKEN_PROGRAM_ID),
  // allowOwnerOffCurve = true: the bag is a PDA
  createAssociatedTokenAccountInstruction(
    payerKp.publicKey, bagAta, bag, mintKp.publicKey, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID,
  ),
  createMintToInstruction(mintKp.publicKey, bagAta, payerKp.publicKey, AMOUNT, [], TOKEN_PROGRAM_ID),
], [payerKp, mintKp]);
if (isFailure(res)) { showLogs(res, 'mint/deposit FAILED'); process.exit(1); }

const readBal = (ata) => {
  const acc = svm.getAccount(ata.toBase58());
  if (!acc) return null;
  return AccountLayout.decode(Buffer.from(acc.data)).amount;
};
console.log('bag ATA        :', bagAta.toBase58());
console.log('bag balance    :', readBal(bagAta), '(deposited)');

// ---- 3. the withdrawal: execute-wrapped TransferChecked --------------
const myAta = getAssociatedTokenAddressSync(mintKp.publicKey, payerKp.publicKey, false, TOKEN_PROGRAM_ID);
res = sendWeb3([
  createAssociatedTokenAccountInstruction(
    payerKp.publicKey, myAta, payerKp.publicKey, mintKp.publicKey, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID,
  ),
], [payerKp]);
if (isFailure(res)) { showLogs(res, 'create my ATA FAILED'); process.exit(1); }

const toUmiIx = (ix) => ({
  programId: publicKey(ix.programId.toBase58()),
  keys: ix.keys.map((k) => ({
    pubkey: publicKey(k.pubkey.toBase58()), isSigner: k.isSigner, isWritable: k.isWritable,
  })),
  data: new Uint8Array(ix.data),
});

const transferIx = createTransferCheckedInstruction(
  bagAta, mintKp.publicKey, myAta,
  bag,              // authority == asset signer PDA; Core signs for it
  AMOUNT, DECIMALS, [], TOKEN_PROGRAM_ID,
);

built = await transactionBuilder()
  .add(execute(umi, {
    asset: { publicKey: assetSigner.publicKey },
    instructions: [toUmiIx(transferIx)],
  }))
  .setFeePayer(umiPayer)
  .setBlockhash(svm.latestBlockhash())
  .buildAndSign(umi);

const withdrawTx = VersionedTransaction.deserialize(umi.transactions.serialize(built));
console.log('\n=== WITHDRAWAL (Core execute -> SPL TransferChecked) ===');
res = svm.sendTransaction(toKitTx(withdrawTx));
showLogs(res, 'withdrawal');

if (isFailure(res)) {
  console.error('\nRESULT: withdrawal FAILED — see the logs above for the originating program.');
  process.exit(1);
}

// ---- 4. verify the tokens actually moved -----------------------------
const bagAfter = readBal(bagAta);
const mineAfter = readBal(myAta);
console.log('\nbag  after     :', bagAfter);
console.log('mine after     :', mineAfter);

if (bagAfter === 0n && mineAfter === AMOUNT) {
  console.log('\nRESULT: SUCCESS — the SPL token came back out of the asset signer PDA.');
} else {
  console.error('\nRESULT: balances did not move as expected.');
  process.exit(1);
}
