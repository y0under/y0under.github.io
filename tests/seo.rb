require "cgi"
require "jekyll"
require "json"
require "rexml/document"
require_relative "site_pages"

config = Jekyll.configuration("safe" => true, "quiet" => true)
root = config.fetch("destination")
base = config.fetch("url").chomp("/") + config["baseurl"].to_s.chomp("/") + "/"
raise "公開URLを確認してください" unless base.start_with?("https://")

def one_value(head, pattern, url)
  matches = head.scan(pattern).flatten
  unless matches.size == 1 && !matches.first.strip.empty?
    raise "#{url} で #{pattern.source} を1件取得できません"
  end
  CGI.unescapeHTML(matches.first)
end

links = {}
indexable = []
titles = {}
descriptions = {}
articles = []
site_pages(root).each do |path|
  url = Addressable::URI.join(base, path.sub(%r{(^|/)index\.html$}, '\1')).normalize.to_s
  html = File.read(File.join(root, path))
  head = html[/<head>.*?<\/head>/m] || raise("#{url} にheadがありません")
  title = one_value(head, %r{<title>(.*?)</title>}m, url)
  canonical = one_value(head, /<link rel="canonical" href="([^"]+)"/, url)
  raise "#{url} の正規URLが不正です" unless canonical == url
  meta = lambda do |name|
    one_value(head, /<meta (?:name|property)="#{Regexp.escape(name)}" content="([^"]*)"/, url)
  end
  description = meta.call("description")
  verification = config["google_site_verification"].to_s
  if url == base && Jekyll.env == "production" && !verification.empty?
    raise "所有権の確認タグが不正です" unless meta.call("google-site-verification") == verification
  elsif head.include?('name="google-site-verification"')
    raise "#{url} に不要な所有権の確認タグがあります"
  end
  image = meta.call("og:image")
  unless image.start_with?(base) && File.file?(File.join(root, image.delete_prefix(base)))
    raise "#{url} の共有画像が見つかりません"
  end
  { "og:url" => url, "og:title" => title, "og:description" => description,
    "twitter:title" => title, "twitter:description" => description,
    "twitter:card" => "summary_large_image", "twitter:image" => image }.each do |name, value|
    raise "#{url} の #{name} が不正です" unless meta.call(name) == value
  end

  data = JSON.parse(head[%r{<script type="application/ld\+json">(.*?)</script>}m, 1].to_s)
  nodes = data.fetch("@graph").to_h { |node| [node.fetch("@type"), node] }
  if %w[book-quiz/ others/audiobook-quiz/ others/suitcase-selector/].include?(url.delete_prefix(base))
    app = nodes.fetch("WebApplication")
    name = if url == base + "book-quiz/"
      html[%r{<a class="identity"[^>]*>(.*?)</a>}m, 1]
    else
      html[%r{<h1>(.*?)</h1>}m, 1]
    end
    unless app["url"] == canonical && app["description"] == description &&
           app["name"] == name.to_s.gsub(/<[^>]+>/, "") &&
           app["isAccessibleForFree"] && !head.include?("noindex")
      raise "#{url} の検索表示と構造化データが一致しません"
    end
  end
  if url == base + "book-quiz/books/"
    books = JSON.parse(File.read("_data/book_quiz/catalog.json")).fetch("genres").flat_map { |g| g.fetch("books") }
    unless html.include?('itemtype="https://schema.org/ItemList"') &&
           html.scan('itemtype="https://schema.org/Book"').size == 100 &&
           books.all? { |book| %w[title author description].all? { |key| html.include?(CGI.escapeHTML(book.fetch(key))) } } &&
           !head.include?("noindex")
      raise "#{url} に本棚の100冊を静的に出力してください"
    end
  end
  if url == base
    raise "サイトのURLが不正です" unless nodes.fetch("WebSite")["url"] == base
  else
    items = nodes.fetch("BreadcrumbList").fetch("itemListElement")
    unless items.first["item"] == base && items.last["item"] == url &&
           items.map { |item| item["position"] } == (1..items.size).to_a
      raise "#{url} のパンくずが不正です"
    end
  end
  if html.include?("<article>")
    raise "#{url} の og:type が不正です" unless meta.call("og:type") == "article"
    article = nodes.fetch("Article")
    unless article["mainEntityOfPage"] == url && article["description"] == description &&
           article["headline"] == one_value(html, %r{<h1>(.*?)</h1>}m, url) &&
           article["datePublished"] == html[/<time datetime="([^"]+)"/, 1]
      raise "#{url} の記事データが不正です"
    end
    articles << url
  end
  links[url] = html.scan(/<a\b[^>]*\bhref="([^"]+)"/).flatten.map do |href|
    Addressable::URI.join(url, CGI.unescapeHTML(href)).normalize.to_s
  end
  next if head.include?('name="robots" content="noindex"')
  indexable << url
  raise "タイトルが重複しています #{titles[title]} と #{url}" if titles.key?(title)
  raise "説明文が重複しています #{descriptions[description]} と #{url}" if descriptions.key?(description)
  titles[title] = url
  descriptions[description] = url
end

missing = articles - links.fetch(base + "articles/")
raise "記事一覧にリンクがありません #{missing}" unless missing.empty?
entries = JSON.parse(File.read(File.join(root, "articles/index.json")))
article_urls = entries.map { |entry| Addressable::URI.join(base, "articles/#{entry.fetch('slug')}/").normalize.to_s }
raise "記事一覧のJSONと公開記事が一致しません" unless article_urls.sort == articles.sort
%w[language-quiz audiobook-quiz suitcase-selector].each do |name|
  quiz = base + "others/#{name}/"
  unless links.fetch(base + "others/").count(quiz) == 1 && !links.fetch(base + "articles/").include?(quiz)
    raise "#{name} のカテゴリ掲載はOthersの1件だけにしてください"
  end
end
quiz = base + "book-quiz/"
unless links.fetch(base + "others/").count(quiz) == 1 && links.fetch(quiz).include?(quiz + "books/") &&
       links.fetch(quiz + "books/").include?(quiz)
  raise "次に読む本診断と本棚の内部リンクが不足しています"
end
%w[book-quiz/ book-quiz/books/ others/language-quiz/ others/audiobook-quiz/ others/suitcase-selector/ products/multi-chart/ articles/designed-by-contract/].each do |path|
  raise "トップから #{path} に移動できません" unless links.fetch(base).include?(base + path) && links.key?(base + path)
end

map = REXML::Document.new(File.read(File.join(root, "sitemap.xml")))
xml_locations = map.get_elements("urlset/url/loc").map(&:text)
raise "sitemap.xml と正規URLの一覧が一致しません" unless xml_locations.sort == indexable.sort
text_locations = File.readlines(File.join(root, "sitemap.txt"), encoding: "UTF-8", chomp: true)
raise "sitemap.txt は sitemap.xml と同じURLを1行に1件ずつ記載してください" unless text_locations == xml_locations

robots = File.readlines(File.join(root, "robots.txt")).map(&:strip)
%w[sitemap.xml sitemap.txt].each do |file|
  raise "robots.txt の #{file} のURLが不正です" unless robots.include?("Sitemap: #{base}#{file}")
end
puts "SEO検証完了（#{indexable.size}ページ、メタデータ・構造化データ・内部リンク・サイトマップ）"
