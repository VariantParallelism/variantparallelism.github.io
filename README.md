# variantparallelism.github.io

Project page of [Variant Parallelism](https://github.com/VariantParallelism/variant-parallelism), a static page
without a build step. Preview it with `python3 -m http.server`.

The results are in `assets/data.js`, in the tables of `index.html`, and in `llms.txt`, a summary for language models
with its text in `tools/llms.template.txt`. After a change of the results,
the style sheet or the scripts, write them again. This also renews the version numbers in the links of `index.html`:

```bash
python tools/make_data.py ../variant-parallelism/results
```

[Apache License 2.0](LICENSE). The font CMU Sans Serif has the
[SIL Open Font License](assets/fonts/OFL.txt).
