// hashAdmin.js
const bcrypt = require('bcryptjs');
const mysql  = require('mysql2/promise');

(async () => {
    const db = await mysql.createConnection({
        host: 'localhost',
        user: 'root',
        password: '123456',
        database: 'catweb'
    });

    // 与 INSERT 语句顺序一致
    const admins = [
        { id: 'admin001', plain: 'admin@123' },
        { id: 'admin002', plain: 'admin@456' },
        { id: 'admin003', plain: 'admin@789' }
    ];

    for (const a of admins) {
        const hash = await bcrypt.hash(a.plain, 10);
        await db.execute('UPDATE admin SET admin_psw = ? WHERE admin_id = ?', [hash, a.id]);
        console.log(`${a.id} 已更新`);
    }

    console.log('管理员密码加密完成！');
    process.exit(0);
})();