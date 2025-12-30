const bcrypt = require('bcryptjs');
const mysql   = require('mysql2/promise');

(async () => {
    const db = await mysql.createConnection({
        host: 'localhost',
        user: 'root',
        password: '123456',
        database: 'catweb'
    });

    const users = [
        { id: 'U001', plain: '123456aA' },
        { id: 'U002', plain: '654321bB' },
        { id: 'U003', plain: 'abcdef12' },
        { id: 'U004', plain: 'fedcba34' },
        { id: 'U005', plain: 'qwer1234' }
    ];

    for (const u of users) {
        const hash = await bcrypt.hash(u.plain, 10);
        await db.execute('UPDATE users SET user_psw = ? WHERE user_id = ?', [hash, u.id]);
        console.log(`${u.id} 已更新`);
    }

    console.log('全部完成！');
    process.exit(0);
})();