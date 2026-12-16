import sys,os,glob,json,re
import ctranslate2,sentencepiece
from functools import lru_cache
class BpeTokenizer:
    def __init__(self, root, language):
        sys.path.append(os.path.join(os.path.dirname(__file__), "bpe-libs"))
        from sacremoses import MosesTokenizer, MosesDetokenizer, MosesPunctNormalizer
        from subword_nmt.apply_bpe import BPE
        self.norm = MosesPunctNormalizer("en")
        self.src = MosesTokenizer("en")
        self.dst = MosesDetokenizer(language)
        with open(os.path.join(root, "bpe.model"), encoding="utf8") as stream:
            self.codec = BPE(stream)
    def encode(self, text, out_type=str):
        return self.codec.segment_tokens(self.src.tokenize(self.norm.normalize(text)))
    def decode(self, tokens):
        return self.dst.detokenize(" ".join(tokens).replace("@@ ", "").split())
@lru_cache(maxsize=4)
def model(pair):
    base=os.path.dirname(os.path.abspath(__file__))
    if pair=="zh_en":base=os.path.join(os.path.dirname(base),"translation")
    root=os.path.join(base,pair) if os.path.isdir(os.path.join(base,pair)) else glob.glob(os.path.join(base,"translate-"+pair+"-*/"))[0]
    return (BpeTokenizer(root,pair[3:]) if pair in ("en_id","en_pl") else sentencepiece.SentencePieceProcessor(model_file=root+"/sentencepiece.model"),
            ctranslate2.Translator(root+"/model",intra_threads=2,compute_type="int8"))
def convert(xs,pair):
    sp,mt=model(pair)
    out=list(xs)
    indexes=[i for i,x in enumerate(xs) if re.search('[一-鿿]' if pair=='zh_en' else '[A-Za-z]',x)]
    if not indexes:return out
    batches=[];positions=[]
    for i in indexes:
        tokens=sp.encode(xs[i],out_type=str)
        for j in range(0,len(tokens),160):
            batches.append(tokens[j:j+160]);positions.append(i)
        out[i]=''
    for i,r in zip(positions,mt.translate_batch(batches,beam_size=2,max_batch_size=16,max_decoding_length=260)):
        out[i]+=(sp.decode(r.hypotheses[0]) if isinstance(sp,BpeTokenizer) else ''.join(r.hypotheses[0]).replace('▁',' ').strip())+' '
    return [x.strip() for x in out]
def translate(xs,lang):
    parts=[];slots=[]
    for i,x in enumerate(xs):
        for p in re.split(r'(https?://\S+|[\w.-]+@[\w.-]+|\d+(?:[.,:/-]\d+)*|\n+|WhatsApp|Chinagoods|TikTok|Instagram|Facebook|WeChat|1688|义乌AI圈)',x):
            if not p:continue
            slots.append(i);parts.append(p)
    idx=[i for i,x in enumerate(parts) if not re.fullmatch(r'https?://\S+|[\w.-]+@[\w.-]+|WhatsApp|Chinagoods|TikTok|Instagram|Facebook|WeChat|义乌AI圈',x)]
    src=[parts[i].replace("义乌"," Yiwu ").replace("档口","店铺") for i in idx]
    for i,v in zip(idx,convert(convert(src,'zh_en'),'en_'+lang)):
        parts[i]=v or parts[i]
    out=['']*len(xs)
    for i,x in zip(slots,parts):out[i]+=x.replace("义乌AI圈","Yiwu AI Circle")
    return out
for line in sys.stdin:
    try:
        req=json.loads(line)
        print(json.dumps(translate(req['texts'],req['to'])),flush=True)
    except Exception as e:
        print(type(e).__name__,file=sys.stderr)
        print('null',flush=True)


