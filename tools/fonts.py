"""fonts/의 글꼴 파일을 만든다. 앱에는 필요 없고, 글꼴을 바꿀 때만 쓴다.

준비: pip install fonttools brotli
      npm pack @kfonts/nanum-gothic@0.2.0 @kfonts/nanum-square-round@0.2.0 을 받아 푼다.
사용: python3 tools/fonts.py 원본.ttf 새이름 굵기 저장할파일.woff2
예:   python3 tools/fonts.py NanumGothic.ttf "Haru Gothic" Regular fonts/gothic-regular-1.woff2

한글 11,172자와 영문, 숫자, 기호만 남기고 한자는 뺀다. 고친 글꼴에는 라이선스(fonts/LICENSE.txt)에 따라 원래 이름을 쓰지 않는다.
휴대폰은 한 번 받은 글꼴을 다시 받지 않으므로, 내용을 바꾸면 파일 이름의 번호도 바꾼다.
"""
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

RANGES = [(0x20, 0x24F), (0x2000, 0x206F), (0x20A0, 0x20BF), (0x2100, 0x22FF), (0x2460, 0x27BF),
          (0x3000, 0x303F), (0x3131, 0x318E), (0x3200, 0x33FF), (0xAC00, 0xD7A3), (0xFF01, 0xFF5E)]

source, family, style, target = sys.argv[1:]
options = subset.Options()
options.layout_features = ['kern', 'liga', 'calt', 'ccmp']
options.hinting = False
options.name_languages = ['*']
options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14, 16, 17]
font = TTFont(source, recalcTimestamp=False)
subsetter = subset.Subsetter(options)
subsetter.populate(unicodes=[code for first, last in RANGES for code in range(first, last + 1)])
subsetter.subset(font)
names = {1: family, 2: style, 3: f'{family} {style} 1', 4: f'{family} {style}', 6: f'{family}-{style}'.replace(' ', ''),
         13: 'SIL Open Font License, Version 1.1', 14: 'https://openfontlicense.org', 16: family, 17: style}
for record in list(font['name'].names):
    if record.nameID in names:
        font['name'].setName(names[record.nameID], record.nameID, record.platformID, record.platEncID, record.langID)
font.flavor = 'woff2'
font.save(target)
