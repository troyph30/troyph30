# Withdrawing an SPL token from a Metaplex Core asset signer PDA

Working notes for Bulltoshi #1094 (`6j2c2pfFCm74dBKP5bgbrw9ntNGyHJu1uuQawD5DRwJL`).

## Status

| Step | State |
|---|---|
| 1. Node project, deps, SDK version | done |
| 2. Re-derive bag PDA | **done, verified** |
| 3. Fetch asset / confirm owner / collection | written, **not run** — no RPC egress |
| 4. Find bag ATA, read balance | written, **not run** |
| 5. Build ATA-create + execute-wrapped transfer | written, **not run** |
| 6. Simulate | **blocked** |
| 7. Send | **blocked** |

Steps 3–7 are blocked by this sandbox's egress policy, not by anything about
Core. Every Solana RPC host tested returns a proxy 403 at CONNECT:

```
api.mainnet-beta.solana.com:443   403  (policy denial)
solana-api.projectserum.com:443   403
rpc.ankr.com:443                  403
mainnet.helius-rpc.com:443        403
api.devnet.solana.com:443         403
```

No simulation has been run. Nothing in this repo reports a simulation result.

## Attempted local verification (LiteSVM) — also blocked, but nearly there

Since mainnet is unreachable, I tried to prove the mechanism locally instead:
run the *real* compiled Core program in [LiteSVM](https://github.com/LiteSVM/litesvm)
(an in-process SVM, no validator binary needed), create a throwaway asset,
deposit an SPL token into its bag, and withdraw it. `litesvm-test.mjs` is that
harness and is complete.

What worked: `litesvm` installs and runs; GitHub release downloads are permitted
(HTTP 206), so the Agave toolchain (v3.0.4, platform-tools v1.51) came down fine.

What blocked it: the Core program cannot be compiled here. The SBF
platform-tools ship cargo **1.84.0**, but mpl-core's dependency tree now pulls
crates requiring `edition2024` (cargo ≥ 1.85) — and `wincode-derive` requires
Rust **1.89**. I worked through this properly rather than by brute force:
dropped `clients/rust` from the workspace to shed the `solana-program-test`
dev-dep chain, used MSRV-aware resolution (`rust-version = "1.84"` +
`CARGO_RESOLVER_INCOMPATIBLE_RUST_VERSIONS=fallback`), and pinned `blake3`,
`base64ct`, `toml_datetime`. Each pass cleared several crates; `wincode-derive`
has no compatible older version in reach. `release.anza.xyz` is blocked, and no
platform-tools newer than v1.54 exists, so there is no cargo ≥ 1.85 available.

**This does not matter on your machine.** You do not need to build anything —
just dump the deployed program straight off mainnet:

```bash
solana program dump CoREENxT6tW1HoK8ypY1SxRMZTcVPm7R94rH4PZNhX7d mpl_core.so
node litesvm-test.mjs ./mpl_core.so
```

That runs the identical `execute()` + `TransferChecked` shape as `withdraw.mjs`
against the real bytecode, with a throwaway asset and mint — so you can prove
the withdrawal path works **before** putting your $1 near it. It prints the
program logs either way, and asserts the balances actually moved.

## Verified offline

SDK: `@metaplex-foundation/mpl-core@1.10.0`, `umi@1.5.1`, `spl-token@0.4.15`.

`derive.mjs` derives the bag two independent ways — raw
`PublicKey.findProgramAddressSync(["mpl-core-execute", asset], CORE)` and the
SDK's `findAssetSignerPda` — for all three published control pairs plus the
target. All four match, both methods, same bumps:

```
control 1  D415Enr… -> 8PB1g1T…  bump 254  MATCH
control 2  5JXghon… -> 6kJQ4Zd…  bump 255  MATCH
control 3  Fde2bz1… -> 7pdjWJu…  bump 255  MATCH
TARGET     6j2c2pf… -> 67yrwwd…  bump 254  MATCH
```

The brief's wire-format claims are confirmed against
`generated/instructions/executeV1.js`: discriminator `31`; accounts
`asset(w), collection(w), assetSigner, payer(w), authority, systemProgram,
programId`; args `{discriminator: u8, instructionData: bytes(u32-prefixed)}`.

## Question 1: does Core execute support SPL transfers, or only SOL?

**It supports arbitrary CPI, including SPL transfers. It is not SOL-only.**
This is settled by the program source, not inference —
`programs/mpl-core/src/processor/execute.rs`:

```rust
fn process_execute(...) -> ProgramResult {
    invoke_signed(
        &Instruction {
            program_id: *program_id,                  // from an account, unconstrained
            accounts: remaining_accounts.iter().map(|account| {
                if *account.key == *asset_signer {
                    AccountMeta { pubkey: *account.key, is_signer: true, .. }
                } else { .. }
            }).collect(),
            data: instruction_data,                   // opaque bytes, uninspected
        },
        remaining_accounts,
        &[&[PREFIX.as_bytes(), asset_key.as_ref(), &[bump]]],
    )
}
```

There is no allowlist of target programs and no inspection of the payload. The
handler promotes the asset signer to `is_signer: true` in the CPI and signs
with the PDA seeds. An SPL `TransferChecked` with the bag as authority is
exactly the shape this is built for. The JS `execute()` helper matches: it
forwards `ix.programId` and `ix.data` verbatim and appends the inner
instruction's keys as remaining accounts, deliberately clearing `isSigner` on
the asset signer because "it only gets signed in the CPI."

So if a withdrawal fails, the interesting failure is somewhere else. Three
places worth knowing about before you publish anything:

**The execute fee.** Every `ExecuteV1` charges a fee *before* the CPI:

```rust
let fee = get_execute_fee()?;
let transfer_ix = system_instruction::transfer(payer.key, asset.key, fee);
```

with `get_execute_fee() = minimum_balance(7) - minimum_balance(0)`, i.e. the
rent-exempt delta for 7 bytes — roughly 48,720 lamports at current rent. It is
paid by the payer **to the asset account**, not to a protocol treasury. Small,
but it is a real precondition: the burner needs SOL beyond the transaction fee.

**Who must sign.** `payer_is_pda` branches the auth model. If payer ==
asset signer, a separate `authority` must sign; otherwise the payer signs and
`resolve_authority` picks the authority. Your case is the ordinary path —
burner is both payer and authority.

**What can veto.** `AssetV1::validate_execute` approves only when
`authority_info.key == self.owner`; the collection abstains outright. Core's
built-in plugins all abstain on Execute — including `FreezeDelegate`, so a
frozen asset does *not* block execute. The only things that can reject are
external plugin adapters (Oracle, LifecycleHook). `withdraw.mjs` prints the
asset's external adapter list so you can see immediately whether any exist.

## Question 2: if it fails, where does the error originate?

The simulation logs disambiguate this, which is why the script prints them
verbatim rather than summarizing. Read the last `Program … failed` line:

- `Program CoREENxT… failed: custom program error: 0x…` — Core rejected it
  before the CPI. Map the code against `MplCoreError`; the likely ones here are
  `InvalidExecutePda`, `MissingSigner`, `NoApprovals` (owner mismatch), or
  `NotAvailable` (compressed asset).
- `Program TokenkegQ… failed: …` — Core signed and the CPI happened; the Token
  program rejected it. `0x4` is `OwnerMismatch` (authority isn't the ATA's
  owner — i.e. the bag ATA wasn't derived with the bag as owner), `0x1` is
  `InsufficientFunds`.
- A Token-program failure is the more informative outcome, because it proves
  the Execute path itself worked and the problem is in how the transfer was
  built.

One derivation subtlety worth flagging: the bag ATA must be derived with
`allowOwnerOffCurve = true`, since the bag is a PDA and off-curve.
`withdraw.mjs` passes `true` for the bag and `false` for your own wallet.

## Question 3: the SOL equivalent

`sol-withdraw.mjs`. Same wrapper, simpler inside. The bag is a system-owned
account with zero data, so it holds lamports directly — no ATA, no mint, no
decimals, and no account to create on the receiving side:

```js
SystemProgram.transfer({ fromPubkey: bag, toPubkey: me, lamports })
```

Because the account carries no data, there is no rent-exempt floor to preserve
and a full drain is legal. The SPL case needs three things the SOL case does
not: an ATA for the bag, an ATA for you (created first if absent), and the
mint's decimals for `TransferChecked`.

## Running it

```bash
cp .env.example .env      # set RPC_URL
# put the burner key in .burner.json (gitignored), or export BURNER_SECRET_KEY
node derive.mjs           # offline, no RPC

# optional: prove the mechanism in LiteSVM first, with no real funds at risk
solana program dump CoREENxT6tW1HoK8ypY1SxRMZTcVPm7R94rH4PZNhX7d mpl_core.so
node litesvm-test.mjs ./mpl_core.so
node withdraw.mjs         # steps 3-6, simulate only
node withdraw.mjs --send  # simulates first, sends only if clean
```

`withdraw.mjs` never sends without `--send`, aborts if the loaded key isn't the
burner, aborts if the burner doesn't own the asset, and aborts on any
simulation error rather than retrying. Mint auto-detection enumerates the bag's
token accounts under both Token and Token-2022 and refuses to guess if more
than one is funded — pass `--mint` in that case.
