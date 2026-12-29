import sys,json
for l in sys.stdin:
    if l.startswith('{'):
        d=json.loads(l); print(d['label'], d['browser'])
        for k,v in d['scenarios'].items(): print(' ',k); print('   ',v['median'])
    else: print(l[:300].rstrip())
