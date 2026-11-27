#!/bin/sh
# Regenerates mobile/src/jurisdictions.ts from the backend registry (single source of truth).
cd "$(dirname "$0")/.." && node -e '
const fs=require("fs");
const j=JSON.parse(fs.readFileSync("backend/app/data/jurisdictions.json")).map(({code,name,kind})=>({code,name,kind}));
fs.writeFileSync("mobile/src/jurisdictions.ts","// GENERATED from backend/app/data/jurisdictions.json by scripts/sync_jurisdictions.sh — do not edit by hand.\nexport type JurisdictionKind = \"state\" | \"district\" | \"territory\" | \"federal\" | \"military\";\nexport type Jurisdiction = { code: string; name: string; kind: JurisdictionKind };\nexport const JURISDICTIONS: Jurisdiction[] = "+JSON.stringify(j,null,1)+";\n");'
