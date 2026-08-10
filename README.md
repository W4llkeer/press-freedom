# PressFreedom Index

On-chain press-freedom incident verification.

The contract logic runs fully on-chain. A decentralised panel of GenLayer validators reads the
submitted evidence, reaches consensus on the outcome, and stores the result on-chain so it cannot be
quietly changed after the fact.

## Live app

https://w4llkeer.github.io/press-freedom/

## Contract

- Network: GenLayer Testnet Bradbury
- Address: `0x76B0fC19A273DD9756482AebE940a49bF3eEdD71`

## Develop

```bash
npm install
npm run dev      # http://localhost:5451
```

## Build

```bash
npm run build    # static output in dist/
```

## Tests

```bash
python -m pytest test_press_freedom_review_paths.py
```

Python test execution requires a local Python environment with the project test dependencies installed.
