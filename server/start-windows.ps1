$ErrorActionPreference = "Stop"
$ServerDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectDir = Split-Path -Parent $ServerDir

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  throw "Node.js پیدا نشد. ابتدا Node.js نسخه LTS را نصب کنید."
}
if (-not (Get-Command ffmpeg -ErrorAction SilentlyContinue) -and -not $env:FFMPEG_PATH) {
  throw "FFmpeg پیدا نشد. آن را نصب کنید یا مسیر ffmpeg.exe را در PATH قرار دهید."
}

$Config = Join-Path $ServerDir "cameras.json"
$Example = Join-Path $ServerDir "cameras.example.json"
if (-not (Test-Path $Config)) {
  Copy-Item $Example $Config
  Write-Host "فایل cameras.json ساخته شد. مسیرهای RTSP و اطلاعات دوربین‌ها را در آن تکمیل کنید."
  notepad $Config
  Read-Host "پس از ذخیره فایل، برای ادامه Enter را بزنید"
}

$env:HOST = "127.0.0.1"
$env:PORT = "8080"
Set-Location $ServerDir
Write-Host "Mine-Camera در http://127.0.0.1:8080 اجرا می‌شود. برای توقف Ctrl+C را بزنید."
npm start
