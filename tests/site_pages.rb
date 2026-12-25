# Search Console needs the original file at the site root, without a layout.
def site_pages(directory)
  verification = "google877a02535384491b.html"
  file = File.join(directory, verification)
  unless File.file?(file) && File.binread(file) == "google-site-verification: #{verification}"
    raise "Search Console の所有権確認ファイル #{verification} が見つからないか、内容が変更されています"
  end

  Dir.glob("**/*.{html,htm}", base: directory) - [verification]
end
