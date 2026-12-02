param(
  [Parameter(Mandatory=$true)][string]$MainPath,
  [Parameter(Mandatory=$true)][string]$BossPath
)
$audioOutput = Join-Path $PSScriptRoot '..\public\audio'
New-Item -ItemType Directory -Path $audioOutput -Force | Out-Null
# Preserve full songs and original files; use AAC rather than Opus-in-MP4 for compatibility.
ffmpeg -hide_banner -loglevel error -y -i $MainPath -map_metadata -1 -vn -c:a aac -b:a 56k -ar 44100 -ac 2 -af 'volume=-2dB' -movflags +faststart (Join-Path $audioOutput 'main.m4a')
if ($LASTEXITCODE -ne 0) { throw 'Main music conversion failed.' }
ffmpeg -hide_banner -loglevel error -y -i $BossPath -map_metadata -1 -vn -c:a aac -b:a 56k -ar 44100 -ac 2 -af 'volume=-1dB' -movflags +faststart (Join-Path $audioOutput 'boss.m4a')
if ($LASTEXITCODE -ne 0) { throw 'Boss music conversion failed.' }
