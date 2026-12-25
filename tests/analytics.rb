# Check the generated pages, including any plain HTML that bypassed Jekyll.
require "jekyll"
require "tmpdir"
require_relative "site_pages"

def check_pages(directory, container_id, production:)
  pages = site_pages(directory)
  raise "HTMLが生成されていません" if pages.empty?

  pages.each do |path|
    file = File.join(directory, path)
    html = File.read(file)
    head = html[/<head\b[^>]*>.*?<\/head>/im] || ""
    # A post may itself contain an escaped example of an Analytics snippet.
    count = html.scan(%r{<script\b[^>]*\bsrc=["']https://www\.googletagmanager\.com/gtm\.js\?}i).length
    if production
      tag = %(<script async src="https://www.googletagmanager.com/gtm.js?id=#{container_id}"></script>)
      unless count == 1 && head.include?(tag) && head.scan("gtag('js', new Date())").length == 1
        raise "#{file} のGTMタグを確認してください。新規ページは先頭にフロントマターを付けてください。"
      end
    elsif count != 0
      raise "#{file} の開発用ページにGTMタグが含まれています"
    end
  end
  pages.length
end

config = Jekyll.configuration("safe" => true, "quiet" => true)
id = config.fetch("gtm_id")
raise "GTMのコンテナIDが不正です" unless id.match?(/\AGTM-[A-Z0-9]+\z/)
production = Jekyll.env == "production"
count = check_pages(config["destination"], id, production: production)

# Build the other environment separately so local previews stay untracked.
Dir.mktmpdir("site-analytics-") do |dir|
  ENV["JEKYLL_ENV"] = production ? "development" : "production"
  Jekyll::Site.new(config.merge("destination" => dir)).process
  check_pages(dir, id, production: !production)
end
puts "GTM検証完了（#{count}ページ、本番は各1件・開発は0件）"
