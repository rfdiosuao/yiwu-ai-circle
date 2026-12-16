import sys,json,re,os
import ctranslate2,sentencepiece
models={}
def convert(text,target):
    pair='zh_en' if target=='en' else 'en_zh'
    root=os.path.join(os.path.dirname(__file__),'translate-'+pair+'-1_9')
    if pair not in models:
        models[pair]=(sentencepiece.SentencePieceProcessor(model_file=root+'/sentencepiece.model'),ctranslate2.Translator(root+'/model',intra_threads=2,compute_type="int8"))
    sp,mt=models[pair]
    def sentence(s):
        if not re.search('[一-鿿]' if target=='en' else '[a-zA-Z]',s):return s
        tokens=sp.encode(s.replace("义乌"," Yiwu ").replace("档口","店铺") if target=="en" else s,out_type=str)
        lines=[tokens[i:i+180] for i in range(0,len(tokens),180)]
        return ' '.join(''.join(x.hypotheses[0]).replace('▁',' ').strip() for x in mt.translate_batch(lines,beam_size=3,max_decoding_length=360))
    result=''.join(sentence(x) for x in re.split(r'(\n+)|(?<=[。！？])',text) if x)
    if target=='zh' and 'yiwu' in text.lower():result=re.sub('义武|义务市|伊乌|伊吾|易乌|Yiwu','义乌',result,flags=re.I)
    return result
d=json.load(sys.stdin)
print(json.dumps([convert(x,d['lang']) for x in d['texts']],ensure_ascii=False))


