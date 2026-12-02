param(
  [Parameter(Mandatory=$true)][string]$MainPath,
  [Parameter(Mandatory=$true)][string]$BossPath
)
$audioOutput = Join-Path $PSScriptRoot '..\public\audio'
New-Item -ItemType Directory -Path $audioOutput -Force | Out-Null
# LAME writes gapless delay/padding metadata. Preserve full songs and original files.
ffmpeg -hide_banner -loglevel error -y -i $MainPath -map_metadata -1 -vn -c:a libmp3lame -b:a 56k -ar 22050 -ac 2 -af 'volume=-2dB' -write_xing 1 (Join-Path $audioOutput 'bgm-main.mp3')
if ($LASTEXITCODE -ne 0) { throw 'Main music conversion failed.' }
ffmpeg -hide_banner -loglevel error -y -i $BossPath -map_metadata -1 -vn -c:a libmp3lame -b:a 56k -ar 22050 -ac 2 -af 'volume=-1dB' -write_xing 1 (Join-Path $audioOutput 'bgm-boss.mp3')
if ($LASTEXITCODE -ne 0) { throw 'Boss music conversion failed.' }
