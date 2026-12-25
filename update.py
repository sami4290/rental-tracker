"""Turn the tax workbook into the app's encrypted data.json.
Use: python3 update.py "<workbook>.xlsx" YYYY-MM-DD
Needs only public.pem. It never writes figures in plain text. Do not commit the workbook."""
import openpyxl,json,sys,datetime as dt
wb=openpyxl.load_workbook(sys.argv[1],data_only=True)
iso=lambda v:v.strftime('%Y-%m-%d') if isinstance(v,dt.datetime) else ''
out=dict(updated=sys.argv[2],years=[],notes=[])
for w in wb:
    if w.title in('Summary','Review notes'):continue
    y=dict(id=w.title,rent=[],mortgage=[],agent=[],expenses=[],days=[])
    def grab(r,cols,key,flag):
        while w[f'B{r}'].value!='Total':
            a=w[f'{cols[2]}{r}']
            if a.value is not None:
                e=[iso(w[f'{cols[0]}{r}'].value),w[f'{cols[1]}{r}'].value if cols[1] else '',round(a.value,2)]
                if key=='expenses': e+=[w[f'F{r}'].value,w[f'I{r}'].value or '']
                if a.comment and 'nconfirmed' in a.comment.text: e=dict(row=e,unconfirmed=True)
                y[key].append(e)
            r+=1
    for r in range(1,w.max_row+1):
        b=w[f'B{r}'].value
        if b=='Rental income' and w[f'B{r+1}'].value=='Date':
            grab(r+2,('B','C','D'),'rent',0);grab(r+2,('F',None,'G'),'mortgage',0);grab(r+2,('I','J','K'),'agent',0)
        if b=='Other expenses': grab(r+2,('B','C','D'),'expenses',0)
        if b=='Days spent in the UK':
            q=r+2
            while w[f'B{q}'].value: y['days'].append([iso(w[f'B{q}'].value),iso(w[f'C{q}'].value)]);q+=1
    out['years'].append(y)
sec=''
for r in wb['Review notes'].iter_rows(min_row=4,min_col=2,max_col=4,values_only=True):
    if r[0] and not r[1]: sec=r[0]
    elif r[0] and r[0]!='Tax year' and sec.startswith('To confirm'): out['notes'].append(list(r))
s=wb['Summary'];g={}
for r in s.iter_rows(min_row=5,min_col=2,values_only=True):
    if r[0]: g[r[0]]=[v for v in r[1:] if v is not None]
for i,y in enumerate(out['years']):
    t=lambda k:sum((e['row'] if isinstance(e,dict) else e)[2] for e in y[k])
    n=t('rent')-t('agent')-t('expenses')-t('mortgage')
    assert abs(n-g['Net cash after mortgage'][i])<.01 and abs(t('rent')-g['Rental income'][i])<.01,(y['id'],n)
    if 'Annualised yield on borrowing' in g:
        # Full-year basis: monthly items run on at the latest amount; everything else is counted once.
        v=lambda k:g[k][i]
        last=lambda k:[(e['row'] if isinstance(e,dict) else e)[2] for e in y[k]][-1]
        left=max(0,12-len(y['mortgage']));cost=t('agent')+t('expenses')+left*v('Monthly agent fee for the months still to come')
        gross=t('rent')+left*last('rent')-cost;net=gross-t('mortgage')-left*last('mortgage')
        assert abs(gross/v('Borrowing')-v('Annualised yield on borrowing'))<1e-6 and abs(net/v('Borrowing')-v('Annualised yield net of mortgage payments'))<1e-6,(y['id'],'yield')
        y['yield']=dict(rate=gross/v('Borrowing'),net=net/v('Borrowing'),borrowing=v('Borrowing'),left=left)
    print(y['id'],round(n,2))
import os,base64
from cryptography.hazmat.primitives import serialization,hashes
from cryptography.hazmat.primitives.asymmetric import padding
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
b=lambda x:base64.b64encode(x).decode();here=os.path.dirname(os.path.abspath(__file__))
pub=serialization.load_pem_public_key(open(os.path.join(here,'public.pem'),'rb').read())
k,iv=os.urandom(32),os.urandom(12)
json.dump(dict(k=b(pub.encrypt(k,padding.OAEP(padding.MGF1(hashes.SHA256()),hashes.SHA256(),None))),iv=b(iv),c=b(AESGCM(k).encrypt(iv,json.dumps(out,ensure_ascii=False).encode(),None))),open(os.path.join(here,'data.json'),'w'))
print('data.json written')
