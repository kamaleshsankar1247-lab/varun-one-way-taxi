#!/usr/bin/env python3
"""Run on a computer WITH internet:  python3 check-images.py  (from this folder, or pass the website folder path)
Lists every Wikimedia Commons photo used by the website and shows OK / FAILED, so a wrong or missing file is caught before publishing."""
import re,sys,glob,os,urllib.request
root=sys.argv[1] if len(sys.argv)>1 else os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','Varun-One-Way-Taxi-Working-Folder')
urls={}
for p in glob.glob(os.path.join(root,'**','*.html'),recursive=True):
    for u in re.findall(r'https://commons\.wikimedia\.org/wiki/Special:FilePath/[^"\s,?]+',open(p,encoding='utf-8').read()):
        urls.setdefault(u,os.path.basename(p))
bad=0
for u,page in sorted(urls.items(),key=lambda x:x[1]):
    try:
        r=urllib.request.urlopen(urllib.request.Request(u+'?width=500',headers={'User-Agent':'Mozilla/5.0'}),timeout=25)
        ok=r.headers.get('Content-Type','').startswith('image/');print(('OK     ' if ok else 'NOT-IMG '),page,u.split('/')[-1]);bad+=not ok
    except Exception as e:
        bad+=1;print('FAILED ',page,u.split('/')[-1],e)
print(len(urls),'photos checked,',bad,'problem(s)')
