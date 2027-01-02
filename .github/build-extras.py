# 公開の直前に、更新に追従する部分を作る。GitHub Actions が strip-dev.py の前に走らせる。
# 手元のファイルは触らない（CI のチェックアウト上でだけ書き換える）。
#
# やること
#   1. 育つゲームの日誌（sodatsu/diary.html）のいちばん新しい日を、トップの「今日の育つゲーム」に入れる
#   2. 日誌・お知らせ・ブログから、更新のフィード（feed.xml, Atom）を作る
#   3. サイトマップのトップと育つゲームの lastmod を、日誌の最新の日付に合わせる
#
# 日誌を書く側は何もしなくていい。新しい日を上に足せば、次の公開で全部に反映される。
# どれかが失敗しても公開は止めない（警告を出して、元のファイルのまま公開する）。

import hashlib
import html
import os
import re
import sys

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else '.')
SITE = 'https://yamaga-syuumei.github.io/'
JST = '+09:00'


def read(p):
    with open(os.path.join(ROOT, p), encoding='utf-8') as f:
        return f.read()


def write(p, s):
    with open(os.path.join(ROOT, p), 'w', encoding='utf-8', newline='\n') as f:
        f.write(s)


def text(s):
    return html.unescape(re.sub(r'<[^>]+>', '', s)).strip()


def diary_entries():
    src = read('sodatsu/diary.html')
    out = []
    for m in re.finditer(r'<article class="entry" id="day-(\d+)">(.*?)</article>', src, re.S):
        day, body = int(m.group(1)), m.group(2)
        d = re.search(r'<time datetime="(\d{4}-\d{2}-\d{2})"', body)
        aim = re.search(r'<dt>今日の狙い</dt>\s*<dd>(.*?)</dd>', body, re.S)
        changed = re.search(r'<dt>変えたこと</dt>\s*<dd>(.*?)</dd>', body, re.S)
        if not d:
            continue
        out.append({
            'day': day,
            'date': d.group(1),
            'aim': text(aim.group(1)) if aim else '',
            'changed': text(changed.group(1)) if changed else '',
        })
    out.sort(key=lambda e: e['day'], reverse=True)
    return out


def set_marker(src, name, value):
    pat = re.compile(r'(<!--%s-->).*?(<!--/%s-->)' % (name, name), re.S)
    return pat.sub(lambda m: m.group(1) + html.escape(value, quote=False) + m.group(2), src)


def update_today(latest):
    src = read('index.html')
    src = set_marker(src, 'today:day', '%d日目' % latest['day'])
    src = set_marker(src, 'today:date', latest['date'].replace('-', '.'))
    if latest['aim']:
        src = set_marker(src, 'today:aim', latest['aim'])
    src = re.sub(r'data-sodatsu-day="\d+"', 'data-sodatsu-day="%d"' % latest['day'], src)
    write('index.html', src)


def news_items():
    src = read('news.html')
    out = []
    for m in re.finditer(
        r'<span class="news-date">(\d{4})\.(\d{2})\.(\d{2})</span>\s*'
        r'<span class="news-body"><span class="news-tag">(.*?)</span>(.*?)</span>\s*</div>', src, re.S):
        y, mo, d, tag, body = m.groups()
        out.append({'date': '%s-%s-%s' % (y, mo, d), 'title': '%s：%s' % (text(tag), text(body)),
                    'summary': text(body), 'url': SITE + 'news.html'})
    return out


def blog_items():
    src = read('blog.html')
    out = []
    for m in re.finditer(
        r'<a class="post-item" href="([^"]+)">\s*<div class="post-date">(\d{4})\.(\d{2})\.(\d{2})</div>\s*'
        r'<h3>(.*?)</h3>\s*<p>(.*?)</p>', src, re.S):
        href, y, mo, d, title, summary = m.groups()
        out.append({'date': '%s-%s-%s' % (y, mo, d), 'title': 'ブログ：' + text(title),
                    'summary': text(summary), 'url': SITE + href})
    return out


def make_feed(entries):
    items = []
    for e in entries:
        items.append({'date': e['date'],
                      'title': '育つゲーム %d日目：%s' % (e['day'], e['aim'] or '日誌'),
                      'summary': e['changed'] or e['aim'],
                      'url': SITE + 'sodatsu/diary.html#day-%d' % e['day']})
    try:
        items += news_items()
    except Exception as ex:  # noqa: BLE001
        print('警告: お知らせを読めませんでした', ex)
    try:
        items += blog_items()
    except Exception as ex:  # noqa: BLE001
        print('警告: ブログ一覧を読めませんでした', ex)
    items.sort(key=lambda i: i['date'], reverse=True)
    items = items[:40]
    if not items:
        return
    esc = lambda s: html.escape(s, quote=True)
    updated = items[0]['date'] + 'T00:00:00' + JST
    parts = [
        '<?xml version="1.0" encoding="utf-8"?>',
        '<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="ja">',
        '  <title>ヒノガタリの更新</title>',
        '  <subtitle>育つゲームの日誌、新作とお知らせ、開発ブログ</subtitle>',
        '  <link href="%s"/>' % SITE,
        '  <link rel="self" href="%sfeed.xml"/>' % SITE,
        '  <id>%s</id>' % SITE,
        '  <updated>%s</updated>' % updated,
        '  <author><name>山賀秀明</name></author>',
    ]
    for it in items:
        stamp = it['date'] + 'T00:00:00' + JST
        parts += [
            '  <entry>',
            '    <title>%s</title>' % esc(it['title']),
            '    <link href="%s"/>' % esc(it['url']),
            '    <id>%s#%s-%s</id>' % (esc(it['url'].split('#')[0]), it['date'],
                                    hashlib.sha1(it['title'].encode('utf-8')).hexdigest()[:8]),
            '    <updated>%s</updated>' % stamp,
            '    <summary>%s</summary>' % esc(it['summary'][:300]),
            '  </entry>',
        ]
    parts.append('</feed>')
    write('feed.xml', '\n'.join(parts) + '\n')


def update_sitemap(latest):
    src = read('sitemap.xml')
    date = latest['date']
    for loc in (SITE, SITE + 'sodatsu/', SITE + 'sodatsu/diary.html'):
        pat = re.compile(r'(<loc>%s</loc>\s*<priority>[^<]*</priority>\s*<lastmod>)[^<]*(</lastmod>)' % re.escape(loc))
        src = pat.sub(lambda m: m.group(1) + date + m.group(2), src)
    write('sitemap.xml', src)


def main():
    try:
        entries = diary_entries()
    except Exception as ex:  # noqa: BLE001
        print('警告: 日誌を読めませんでした', ex)
        entries = []
    steps = []
    if entries:
        steps.append(('今日の育つゲーム', lambda: update_today(entries[0])))
        steps.append(('サイトマップ', lambda: update_sitemap(entries[0])))
    steps.append(('フィード', lambda: make_feed(entries)))
    for name, fn in steps:
        try:
            fn()
            print('OK:', name)
        except Exception as ex:  # noqa: BLE001
            print('警告: %s を作れませんでした' % name, ex)


if __name__ == '__main__':
    main()
