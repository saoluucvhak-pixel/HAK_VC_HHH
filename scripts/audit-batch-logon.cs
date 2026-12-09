// Windows Release Audit: grant and remove the right for the temporary test account only.
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Security.Principal;

public static class AuditBatchLogon {
    [StructLayout(LayoutKind.Sequential)]
    struct ObjectAttributes {
        public int Length;
        public IntPtr RootDirectory, ObjectName;
        public uint Attributes;
        public IntPtr SecurityDescriptor, SecurityQualityOfService;
    }

    [StructLayout(LayoutKind.Sequential)]
    struct UnicodeString {
        public ushort Length, MaximumLength;
        public IntPtr Buffer;
    }

    [DllImport("advapi32.dll")]
    static extern uint LsaOpenPolicy(IntPtr system, ref ObjectAttributes attributes, uint access, out IntPtr policy);
    [DllImport("advapi32.dll")]
    static extern uint LsaAddAccountRights(IntPtr policy, byte[] sid, ref UnicodeString right, uint count);
    [DllImport("advapi32.dll")]
    static extern uint LsaRemoveAccountRights(IntPtr policy, byte[] sid, byte allRights, ref UnicodeString right, uint count);
    [DllImport("advapi32.dll")]
    static extern int LsaNtStatusToWinError(uint status);
    [DllImport("advapi32.dll")]
    static extern uint LsaClose(IntPtr policy);

    static void Check(uint status) {
        if (status != 0) throw new Win32Exception(LsaNtStatusToWinError(status));
    }

    public static void Set(string sidString, bool enabled) {
        const string name = "SeBatchLogonRight";
        var sid = new SecurityIdentifier(sidString);
        var bytes = new byte[sid.BinaryLength];
        sid.GetBinaryForm(bytes, 0);
        var attributes = new ObjectAttributes { Length = Marshal.SizeOf(typeof(ObjectAttributes)) };
        const uint policyLookupNames = 0x00000800;
        const uint policyCreateAccount = 0x00000010;
        IntPtr policy;
        Check(LsaOpenPolicy(IntPtr.Zero, ref attributes, policyLookupNames | policyCreateAccount, out policy));
        try {
            var right = new UnicodeString {
                Length = (ushort)(name.Length * 2),
                MaximumLength = (ushort)((name.Length + 1) * 2),
                Buffer = Marshal.StringToHGlobalUni(name)
            };
            try {
                Check(enabled ? LsaAddAccountRights(policy, bytes, ref right, 1)
                    : LsaRemoveAccountRights(policy, bytes, 0, ref right, 1));
            } finally { Marshal.FreeHGlobal(right.Buffer); }
        } finally { LsaClose(policy); }
    }
}
