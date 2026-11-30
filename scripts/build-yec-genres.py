#!/usr/bin/env python3
"""Populate verified primary genres from exact Apple iTunes catalog matches."""
import csv, datetime as dt, io, json, os, pathlib, re, time, unicodedata
from collections import defaultdict
from urllib.request import Request, urlopen
from urllib.parse import urlencode

BASE = "https://docs.google.com/spreadsheets/d/1t6_7SOlspmNYrXq8PSfJ74frIdrWwQBFITQ3bQmRzeg/export?format=csv&gid="
SHEETS = {"song":"904867620","album":"1940039611","artist":"1568177610"}
FILE = pathlib.Path("data/yec-genre-metadata.json")
LIMIT = int(os.environ.get("GENRE_LOOKUP_LIMIT","240"))
def get(url):
    with urlopen(Request(url,headers={"User-Agent":"DaegonCharts genre catalog/1.0"}),timeout=45) as r:
        return r.read()
def norm(s):
    s=unicodedata.normalize("NFD",str(s or "")).lower()
    s="".join(c for c in s if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+"," ",s).strip()
def date(s):
    for fmt in ("%Y-%m-%d","%d/%m/%Y","%Y/%m/%d","%d-%m-%Y","%m/%d/%Y","%d/%m/%y"):
        try: return dt.datetime.strptime(s.strip(),fmt).date()
        except ValueError: pass
    return None
def end(y):
    explicit={2022:"2022-11-12",2023:"2023-10-21",2024:"2024-10-19",2025:"2025-10-18",2026:"2026-10-17"}
    if y in explicit: return dt.date.fromisoformat(explicit[y])
    d=dt.date(y,11 if y<=2021 else 10,1)
    return d+dt.timedelta(days=(5-d.weekday())%7+(7 if y<=2021 else 14))
def yec(d): return d.year+(d>end(d.year))
def number(s):
    s=re.sub(r"[^\d-]","",str(s or ""))
    return int(s) if s and s!="-" else 0
def pick(row,keys):
    return next((row[k] for k in keys if k in row),"")
def catalog_match(kind,name,artist,country):
    query={"term":name if kind=="artist" else name+" "+artist,"country":country,"entity":{"artist":"musicArtist","song":"song","album":"album"}[kind],"limit":50}
    data=json.loads(get("https://itunes.apple.com/search?"+urlencode(query)))
    matches=[]
    for hit in data.get("results",[]):
        if kind=="artist":
            if norm(hit.get("artistName"))!=norm(name): continue
        elif norm(hit.get("artistName"))!=norm(artist) or norm(hit.get("trackName" if kind=="song" else "collectionName"))!=norm(name): continue
        genre=hit.get("primaryGenreName")
        if genre and genre.lower()!="music": matches.append(genre)
    return matches[0] if matches and len(set(matches))==1 else None
def main():
    db=json.loads(FILE.read_text()) if FILE.exists() else {"entries":{}}
    entries=db.setdefault("entries",{})
    scores=defaultdict(int); labels={}; recent={}
    today=dt.date.today()
    for kind,gid in SHEETS.items():
        for row in csv.DictReader(io.StringIO(get(BASE+gid).decode("utf-8-sig"))):
            row={k.strip().lower():v or "" for k,v in row.items() if k}
            d=date(pick(row,["date","chart date"]))
            if not d or d<dt.date(2017,6,24) or end(yec(d))>today: continue
            name=pick(row,{"artist":["artist","artists"],"song":["song","title","track"],"album":["album"]}[kind]).strip()
            artist=pick(row,["artist","artists"]).strip()
            if not name: continue
            key=kind+"|"+norm(name)+("" if kind=="artist" else "|"+norm(artist))
            labels[key]=(kind,name,artist)
            year=yec(d)
            if recent.get(key,0)<year: recent[key]=year; scores[key]=0
            if recent[key]==year: scores[key]+=number(pick(row,["points"] if kind=="song" else ["units","spins","sales","streams","audience"]))
    # Latest completed editions first, then each item's accumulated performance.
    # Retry no-match records only after a cooldown; never overwrite editorial entries.
    due=[]
    for key in labels:
        e=entries.get(key,{})
        if e.get("genre") or e.get("source")=="editorial": continue
        if e.get("checked") and e["checked"]>(today-dt.timedelta(days=30)).isoformat(): continue
        due.append(key)
    due.sort(key=lambda k:(-recent[k],-scores[k],k))
    # Allocate lookups fairly across all three charts: scores use different units.
    queues={kind:[k for k in due if labels[k][0]==kind] for kind in SHEETS}
    batch=[]
    while len(batch)<LIMIT and any(queues.values()):
        for kind in ("artist","album","song"):
            if queues[kind] and len(batch)<LIMIT: batch.append(queues[kind].pop(0))
    for key in batch:
        kind,name,artist=labels[key]
        try:
            genre=catalog_match(kind,name,artist,"br")
            time.sleep(3.3)
            if not genre:
                genre=catalog_match(kind,name,artist,"us")
                time.sleep(3.3)
            entries[key]={"genre":genre,"source":"apple-itunes-exact" if genre else "unresolved","checked":today.isoformat()}
        except Exception as exc:
            print("Lookup stopped:",str(exc),flush=True)
            break
    db["schema"]=1
    FILE.parent.mkdir(exist_ok=True)
    FILE.write_text(json.dumps(db,ensure_ascii=False,indent=2,sort_keys=True)+"\n")
    print("Classified:",sum(bool(e.get("genre")) for e in entries.values()),"of",len(labels))
if __name__=="__main__": main()
