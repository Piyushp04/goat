param([string]$Sdk=$env:ANDROID_HOME)
$ErrorActionPreference='Stop'
if(!$Sdk){throw 'Set ANDROID_HOME or pass -Sdk'}
$env:ANDROID_HOME=$Sdk
Push-Location $PSScriptRoot
try {
    gradle assembleDebug
    if($LASTEXITCODE){throw 'Android build failed'}
    Copy-Item (Get-ChildItem build/outputs/apk/debug/*.apk | Select-Object -First 1).FullName Nutrinova-local.apk
} finally { Pop-Location }
