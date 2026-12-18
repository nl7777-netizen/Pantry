' Pantry LAN server — start hidden (used by the "Pantry LAN Server" logon task).
' Runs scripts/lan-server.mjs with no console window, from this script's folder.
Option Explicit
Dim fso, shell, scriptDir, nodeExe, cmd
Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")
scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
nodeExe = "C:\Users\nickl\AppData\Local\pi-node\current\node.exe"
If Not fso.FileExists(nodeExe) Then nodeExe = "node"  ' fall back to PATH
cmd = """" & nodeExe & """ """ & scriptDir & "\lan-server.mjs"""
shell.Run cmd, 0, False