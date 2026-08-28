# Third-party dieline fixtures — provenance

`becf1110d.dxf` and `becf11104.pdf` were downloaded by the founder from
his own **free-tier account at diecuttemplates.com** (template family
BECF-1110x, "Cartons — Tuck top auto bottom boxes").

They are kept here for ONE purpose: as ground truth for the dieline
reader, so our measured-blank path can be proven correct against a file
we did not generate.

They are **not** ours and **not** part of the product:

- do not redistribute them, and do not ship them in PMOS or any download
- do not publish this repo publicly with these files in it
- nothing in `src/` is derived from their file — the reader parses the
  open DXF and PDF formats, and the carton itself (tuck top, auto/crash
  bottom) is standard trade geometry, not their invention

If either file is missing the tests that use it skip rather than fail.
