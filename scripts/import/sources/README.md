# Import sources (not committed)

The importer reads these local clones. They are excluded from git because the question data belongs to third
parties — see `DATA_SCHEMA.md#licensing`.

```bash
mkdir -p scripts/import/sources
cd scripts/import/sources

git clone --depth 1 https://github.com/SangbitDas/bcs-dataset.git bcs-dataset
git clone --depth 1 https://github.com/shemolroy/ntrc-questionsbank.git ntrc-questionsbank
git clone --depth 1 https://github.com/9thgradeai/9th-grade-ai-next.git 9th-grade-ai

# the BCS syllabus tree (MIT)
cp 9th-grade-ai/database/data/taxonomy.json taxonomy.json
```

Then, from the project root:

```bash
pnpm data:import      # writes public/data/**
pnpm data:validate
```

Custom locations:

```bash
node scripts/import/build-dataset.mjs \
  --bcs "D:/datasets/bcs-dataset" \
  --ntrca "D:/datasets/ntrc-questionsbank" \
  --taxonomy "D:/datasets/taxonomy.json"
```

`9th-grade-ai-next` may fail to check out on Windows (very long/filtered paths). In that case fetch only the
two files you need:

```bash
git clone --no-checkout --depth 1 https://github.com/9thgradeai/9th-grade-ai-next.git 9th-grade-ai
cd 9th-grade-ai
git show HEAD:database/data/taxonomy.json > ../taxonomy.json
```
