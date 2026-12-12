# 修正文件可读性：把本目录内每个文件原地复制一遍，让其他程序能正常读取。
# 用法：powershell -ExecutionPolicy Bypass -File .\fix-files.ps1
$ErrorActionPreference = 'Stop'
$base = Split-Path -Parent $MyInvocation.MyCommand.Path
$n = 0
$fail = 0
Get-ChildItem -LiteralPath $base -Recurse -File |
  Where-Object { $_.Name -notlike '*.__fix' } |
  ForEach-Object {
    $src = $_.FullName
    $tmp = $src + '.__fix'
    try {
      Copy-Item -LiteralPath $src -Destination $tmp -Force
      Move-Item -LiteralPath $tmp -Destination $src -Force
      $script:n++
    } catch {
      $script:fail++
      Write-Warning ("失败: " + $src)
    }
  }
Write-Host ("已修正 {0} 个文件，失败 {1} 个。" -f $n, $fail)
