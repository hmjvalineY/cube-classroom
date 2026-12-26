# 沒有安裝 Node.js 的電腦用的本機伺服器（Windows 內建的 PowerShell 就能執行，不用安裝任何東西）。
# 由「啟動魔方教室.bat」呼叫；只在這台電腦上開啟。
param([int]$Port = 33333, [switch]$Open)

$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..')).TrimEnd('\') + '\'
$types = @{
  '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'; '.mjs' = 'text/javascript; charset=utf-8'
  '.css' = 'text/css; charset=utf-8'; '.webmanifest' = 'application/manifest+json; charset=utf-8'; '.json' = 'application/json; charset=utf-8'
  '.svg' = 'image/svg+xml'; '.png' = 'image/png'; '.md' = 'text/plain; charset=utf-8'
}

$listener = $null
for ($p = $Port; $p -lt $Port + 20; $p++) {
  $try = New-Object Net.HttpListener
  $try.Prefixes.Add("http://localhost:$p/")
  try { $try.Start(); $listener = $try; break } catch { $try.Close() }
  # 重複雙擊啟動檔：已經開著的話，直接開網頁就好
  try {
    $running = Invoke-WebRequest "http://localhost:$p/manifest.webmanifest" -UseBasicParsing -TimeoutSec 2
    if ([Text.Encoding]::UTF8.GetString($running.RawContentStream.ToArray()).Contains('魔方教室')) {
      Write-Host "魔方教室已經在執行了：http://localhost:$p/"
      if ($Open) { Start-Process "http://localhost:$p/" }
      exit 0
    }
  } catch { }
}
if (-not $listener) { Write-Host '找不到可用的連接埠'; exit 1 }

$url = "http://localhost:$p/"
Write-Host "魔方教室已啟動：$url"
Write-Host '關閉這個視窗就會停止。'
if ($Open) { Start-Process $url }

while ($listener.IsListening) {
  $context = $listener.GetContext()
  $response = $context.Response
  try {
    $rel = [Uri]::UnescapeDataString($context.Request.Url.AbsolutePath).TrimStart('/')
    if ($rel -eq '' -or $rel.EndsWith('/')) { $rel += 'index.html' }
    $file = [IO.Path]::GetFullPath((Join-Path $root $rel))
    # 不讓網址跳出專案資料夾，也不提供隱藏檔
    $ok = $file.StartsWith($root, [StringComparison]::OrdinalIgnoreCase) -and -not ($rel -split '[\\/]' | Where-Object { $_.StartsWith('.') }) -and [IO.File]::Exists($file)
    if ($ok) {
      $bytes = [IO.File]::ReadAllBytes($file)
      $type = $types[[IO.Path]::GetExtension($file).ToLower()]
      $response.ContentType = if ($type) { $type } else { 'application/octet-stream' }
    } else {
      $response.StatusCode = 404
      $response.ContentType = 'text/plain; charset=utf-8'
      $bytes = [Text.Encoding]::UTF8.GetBytes('找不到檔案')
    }
    $response.Headers['Cache-Control'] = 'no-cache'
    $response.ContentLength64 = $bytes.Length
    if ($context.Request.HttpMethod -ne 'HEAD') { $response.OutputStream.Write($bytes, 0, $bytes.Length) }
  } catch { try { $response.StatusCode = 404 } catch { } } finally { try { $response.Close() } catch { } }
}
