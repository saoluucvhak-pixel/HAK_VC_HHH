'use strict';
const { CredentialRecovery } = require('../../src/licensing/recovery-credential');
const { PRODUCT } = require('../../src/licensing/protocol');

// Chỉ adapter QA. Credential nội bộ do adapter quản lý; xác thực Windows và SID nằm ngoài quyền HAKR1.
class InstallCredentialRecovery extends CredentialRecovery {
  constructor({ db, readBinding, account, changeCredential, verify, now }) {
    super({ db, scope: 'INSTALL_ADMIN', verify, now });
    Object.assign(this, { readBinding, account, changeCredential });
  }

  binding() {
    const { installId, machineId } = this.readBinding();
    if (!installId || !machineId) throw new Error('Thiếu định danh bản cài');
    return { product: PRODUCT, scope: this.scope, mst: null, companyId: null, databaseId: null, installId, machineId };
  }
}

module.exports = { InstallCredentialRecovery };
