param([switch]$CompileOnly)
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Text;
using System.Runtime.InteropServices;
using System.Security.Principal;
public static class HakInstallAdmin {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  struct Prompt {
    public int size;
    public IntPtr parent;
    public string message;
    public string caption;
    public IntPtr banner;
  }
  [DllImport("credui.dll", CharSet = CharSet.Unicode)]
  static extern int CredUIPromptForCredentials(ref Prompt info, string target, IntPtr ctx, int error,
    StringBuilder user, int userLength, StringBuilder password, int passwordLength, ref int save, int flags);
  [DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern bool LogonUser(string user, string domain, StringBuilder password, int logonType, int provider, out IntPtr token);
  [DllImport("kernel32.dll")]
  static extern bool CloseHandle(IntPtr handle);
  public static string Authenticate(string currentName) {
    var user = new StringBuilder(currentName, 513);
    var password = new StringBuilder(513);
    var info = new Prompt {
      size = Marshal.SizeOf(typeof(Prompt)), caption = "VC Cost — Install Admin",
      message = "Xác thực tài khoản Windows để quản trị bản cài."
    };
    int save = 0;
    IntPtr token = IntPtr.Zero;
    try {
      // Generic credential dialog, always prompt, do not persist, exclude certificates.
      int status = CredUIPromptForCredentials(ref info, "HAK VC Cost Install Admin", IntPtr.Zero, 0,
        user, user.Capacity, password, password.Capacity, ref save, 0x4008A);
      if (status != 0 || password.Length == 0) return null;
      string name = user.ToString();
      int slash = name.IndexOf('\\');
      string domain = slash >= 0 ? name.Substring(0, slash) : (name.Contains("@") ? null : ".");
      if (slash >= 0) name = name.Substring(slash + 1);
      if (!LogonUser(name, domain, password, 2, 0, out token)) return null;
      using (var identity = new WindowsIdentity(token)) return identity.User.Value;
    } finally {
      for (int i = 0; i < password.Length; ++i) password[i] = '\0';
      if (token != IntPtr.Zero) CloseHandle(token);
    }
  }
}
'@
if ($CompileOnly) { exit 0 }
$current = [Security.Principal.WindowsIdentity]::GetCurrent()
$sid = [HakInstallAdmin]::Authenticate($current.Name)
if (-not $sid) { exit 3 }
$owner = (Get-Acl -LiteralPath $env:VCCOST_INSTALL_ADMIN_ROOT).GetOwner([Security.Principal.SecurityIdentifier]).Value
@{ sid = $sid; currentSid = $current.User.Value; ownerSid = $owner } | ConvertTo-Json -Compress
