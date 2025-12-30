require('dotenv').config();
const express = require('express');
const router = express.Router(); // 创建独立路由实例
const mysql = require('mysql2');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

// 中间件
app.use(cors({ origin: 'http://localhost:63342', credentials: true }));

// 处理 multipart/form-data 的中间件
app.use((req, res, next) => {
    if (req.headers['content-type']?.includes('multipart/form-data')) {
        return next();   // 直接跳出，不再经过后面的 json/urlencoded
    }
    next();
});

// JSON/URL 解析（只对非 multipart 生效）
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static('uploads'));

// 确保 uploads 目录存在
if (!fs.existsSync('uploads')) {
    fs.mkdirSync('uploads', { recursive: true });
}

// 数据库连接
const db = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '123456',
    database: process.env.DB_NAME || 'catweb',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    charset: 'utf8mb4'
});

// 验证Token中间件
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) return res.status(401).json({ code: 401, message: '未授权访问' });

    jwt.verify(token, process.env.JWT_SECRET || 'cat_adoption_secret', (err, user) => {
        if (err) return res.status(403).json({ code: 403, message: 'Token无效' });
        req.user = user;
        next();
    });
};

// 验证管理员Token中间件
const authenticateAdmin = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) return res.status(401).json({ code: 401, message: '未授权访问' });

    jwt.verify(token, process.env.JWT_SECRET || 'cat_adoption_secret', (err, admin) => {
        if (err) return res.status(403).json({ code: 403, message: 'Token无效' });
        if (admin.role !== '管理员') {
            return res.status(403).json({ code: 403, message: '需要管理员权限' });
        }
        req.admin = admin;
        next();
    });
};

// 文件上传配置
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, 'uploads/');
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
    }
});

const upload = multer({
    storage: storage,
    limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
    fileFilter: (req, file, cb) => {
        const allowedTypes = /jpeg|jpg|png|gif/;
        const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
        const mimetype = allowedTypes.test(file.mimetype);

        if (mimetype && extname) {
            return cb(null, true);
        } else {
            cb(new Error('只允许上传图片文件'));
        }
    }
});

// 健康检查
app.get('/api/health', (req, res) => {
    res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

/* ===== 用户相关接口 ===== */

// 用户注册
app.post('/api/user/register', async (req, res) => {
    try {
        const { user_id, user_psw, user_name, user_gender, user_job, user_tele } = req.body;

        // 检查用户ID是否已存在
        const [existingUser] = await db.promise().query(
            'SELECT user_id FROM users WHERE user_id = ?',
            [user_id]
        );

        if (existingUser.length > 0) {
            return res.status(400).json({ code: 400, message: '用户ID已存在' });
        }

        // 检查手机号是否已注册
        const [existingTele] = await db.promise().query(
            'SELECT user_tele FROM users WHERE user_tele = ?',
            [user_tele]
        );

        if (existingTele.length > 0) {
            return res.status(400).json({ code: 400, message: '手机号已注册' });
        }

        // 加密密码
        const hashedPassword = await bcrypt.hash(user_psw, 10);

        // 插入用户
        const [result] = await db.promise().query(
            `INSERT INTO users (user_id, user_psw, user_gender, user_job, user_tele, user_name)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [user_id, hashedPassword, user_gender, user_job, user_tele, user_name]
        );

        res.json({
            code: 200,
            message: '注册成功',
            data: { user_id, user_name }
        });

    } catch (error) {
        console.error('注册错误:', error);
        res.status(500).json({ code: 500, message: '服务器错误' });
    }
});

// 用户登录
app.post('/api/user/login', async (req, res) => {
    try {
        const { user_id, user_psw } = req.body;

        // 查询用户
        const [users] = await db.promise().query(
            'SELECT * FROM users WHERE user_id = ?',
            [user_id]
        );

        if (users.length === 0) {
            return res.status(401).json({ code: 401, message: '用户不存在' });
        }

        const user = users[0];

        // 验证密码
        const validPassword = await bcrypt.compare(user_psw, user.user_psw);
        if (!validPassword) {
            return res.status(401).json({ code: 401, message: '密码错误' });
        }

        // 生成Token
        const token = jwt.sign(
            {
                user_id: user.user_id,
                user_name: user.user_name,
                user_tele: user.user_tele,
                role: '用户'
            },
            process.env.JWT_SECRET || 'cat_adoption_secret',
            { expiresIn: '24h' }
        );

        // 移除密码字段
        const { user_psw: _, ...userWithoutPassword } = user;

        res.json({
            code: 200,
            message: '登录成功',
            data: {
                token,
                user: userWithoutPassword
            }
        });

    } catch (error) {
        console.error('登录错误:', error);
        res.status(500).json({ code: 500, message: '服务器错误' });
    }
});

// 用户退出
app.post('/api/user/logout', authenticateToken, async (req, res) => {
    try {
        res.json({
            code: 200,
            message: '退出成功'
        });
    } catch (error) {
        console.error('退出错误:', error);
        res.status(500).json({ code: 500, message: '服务器错误' });
    }
});

// 获取用户信息
app.get('/api/user/profile', authenticateToken, async (req, res) => {
    try {
        const user_id = req.user.user_id;

        const [users] = await db.promise().query(
            `SELECT user_id, user_name, user_gender, user_job, user_tele
             FROM users
             WHERE user_id = ?`,
            [user_id]
        );

        if (users.length === 0) {
            return res.status(404).json({ code: 404, message: '用户不存在' });
        }

        res.json({
            code: 200,
            message: '获取成功',
            data: users[0]
        });

    } catch (error) {
        console.error('获取用户信息错误:', error);
        res.status(500).json({ code: 500, message: '服务器错误' });
    }
});

// 更新用户信息
app.put('/api/user/profile', authenticateToken, async (req, res) => {
    try {
        const user_id = req.user.user_id;
        const { user_name, user_gender, user_job, user_tele } = req.body;

        // 检查手机号是否已被其他用户使用
        if (user_tele) {
            const [existing] = await db.promise().query(
                'SELECT user_id FROM users WHERE user_tele = ? AND user_id != ?',
                [user_tele, user_id]
            );

            if (existing.length > 0) {
                return res.status(400).json({ code: 400, message: '手机号已被其他用户使用' });
            }
        }

        const updateFields = [];
        const params = [];

        if (user_name !== undefined) {
            updateFields.push('user_name = ?');
            params.push(user_name);
        }

        if (user_gender !== undefined) {
            updateFields.push('user_gender = ?');
            params.push(user_gender);
        }

        if (user_job !== undefined) {
            updateFields.push('user_job = ?');
            params.push(user_job);
        }

        if (user_tele !== undefined) {
            updateFields.push('user_tele = ?');
            params.push(user_tele);
        }

        if (updateFields.length === 0) {
            return res.status(400).json({ code: 400, message: '没有要更新的字段' });
        }

        params.push(user_id);

        await db.promise().query(
            `UPDATE users SET ${updateFields.join(', ')} WHERE user_id = ?`,
            params
        );

        res.json({
            code: 200,
            message: '更新成功'
        });

    } catch (error) {
        console.error('更新用户信息错误:', error);
        res.status(500).json({ code: 500, message: '服务器错误' });
    }
});

// 修改密码
app.put('/api/user/password', authenticateToken, async (req, res) => {
    try {
        const user_id = req.user.user_id;
        const { old_password, new_password } = req.body;

        // 验证旧密码
        const [users] = await db.promise().query(
            'SELECT user_psw FROM users WHERE user_id = ?',
            [user_id]
        );

        if (users.length === 0) {
            return res.status(404).json({ code: 404, message: '用户不存在' });
        }

        const validPassword = await bcrypt.compare(old_password, users[0].user_psw);
        if (!validPassword) {
            return res.status(400).json({ code: 400, message: '原密码错误' });
        }

        // 加密新密码
        const hashedPassword = await bcrypt.hash(new_password, 10);

        await db.promise().query(
            'UPDATE users SET user_psw = ? WHERE user_id = ?',
            [hashedPassword, user_id]
        );

        res.json({
            code: 200,
            message: '密码修改成功'
        });

    } catch (error) {
        console.error('修改密码错误:', error);
        res.status(500).json({ code: 500, message: '服务器错误' });
    }
});

/* ===== 管理员相关接口 ===== */

// 管理员登录
app.post('/api/admin/login', async (req, res) => {
    try {
        const { admin_id, admin_psw } = req.body;

        // 查询管理员
        const [admins] = await db.promise().query(
            'SELECT * FROM admin WHERE admin_id = ?',
            [admin_id]
        );

        if (admins.length === 0) {
            return res.status(401).json({ code: 401, message: '管理员不存在' });
        }

        const admin = admins[0];

        // 验证密码
        const validPassword = await bcrypt.compare(admin_psw, admin.admin_psw);
        if (!validPassword) {
            return res.status(401).json({ code: 401, message: '密码错误' });
        }

        // 生成Token
        const token = jwt.sign(
            {
                admin_id: admin.admin_id,
                role: '管理员'
            },
            process.env.JWT_SECRET || 'cat_adoption_secret',
            { expiresIn: '12h' }
        );

        // 移除密码字段
        const { admin_psw: _, ...adminWithoutPassword } = admin;

        res.json({
            code: 200,
            message: '登录成功',
            data: {
                token,
                admin: adminWithoutPassword
            }
        });

    } catch (error) {
        console.error('管理员登录错误:', error);
        res.status(500).json({ code: 500, message: '服务器错误' });
    }
});

/* ===== 猫咪管理接口 ===== */

// 获取猫咪列表（分页+筛选） - 公共接口
// 获取猫咪列表（分页+筛选） - 公共接口
app.get('/api/cats', async (req, res) => {
    try {
        const {
            page = 1,
            pageSize = 8,
            breed = '',
            age = '',
            gender = '',
            status = '',
            keyword = ''
        } = req.query;

        const offset = (page - 1) * pageSize;

        // 构建查询条件
        let whereClause = 'WHERE is_deleted = 0';
        const params = [];

        if (breed) {
            whereClause += ' AND breed = ?';
            params.push(breed);
        }

        // 修改年龄筛选逻辑
        if (age) {
            // 从cat_age字段中提取数字部分（月份数）
            // cat_age格式为"X个月"，需要提取X
            whereClause += ' AND CAST(SUBSTRING_INDEX(cat_age, \'个月\', 1) AS UNSIGNED)';

            switch(age) {
                case '3个月以下':
                    whereClause += ' < 3';
                    break;
                case '3-6个月':
                    whereClause += ' BETWEEN 3 AND 6';
                    break;
                case '6-12个月':
                    whereClause += ' BETWEEN 6 AND 12';
                    break;
                case '1岁以上':
                    whereClause += ' >= 12';
                    break;
                default:
                    // 如果传入其他值，使用精确匹配
                    whereClause += ' = ?';
                    params.push(age);
            }
        }

        if (gender) {
            whereClause += ' AND cat_gender = ?';
            params.push(gender);
        }

        if (status) {
            whereClause += ' AND adoption_status = ?';
            params.push(status);
        }

        if (keyword) {
            whereClause += ' AND (cat_name LIKE ? OR breed LIKE ?)';
            params.push(`%${keyword}%`, `%${keyword}%`);
        }

        // 查询总数
        const [countResult] = await db.promise().query(
            `SELECT COUNT(*) as total FROM cats ${whereClause}`,
            params
        );

        const total = countResult[0].total;
        const totalPages = Math.ceil(total / pageSize);

        // 查询数据
        const queryParams = [...params, parseInt(pageSize), offset];
        const [cats] = await db.promise().query(
            `SELECT cat_id, cat_name, breed, cat_age, cat_gender,
                    health_status, is_neutered, vaccination, adoption_status,
                    personality, primary_photo, created_time
             FROM cats
             ${whereClause}
             ORDER BY created_time DESC
             LIMIT ? OFFSET ?`,
            queryParams
        );

        res.json({
            code: 200,
            message: '获取成功',
            data: {
                list: cats,
                pagination: {
                    page: parseInt(page),
                    pageSize: parseInt(pageSize),
                    total,
                    totalPages
                }
            }
        });

    } catch (error) {
        console.error('获取猫咪列表错误:', error);
        res.status(500).json({ code: 500, message: '服务器错误' });
    }
});

// 获取猫咪详情 - 公共接口
app.get('/api/cats/:id', async (req, res) => {
    try {
        const { id } = req.params;

        const [cats] = await db.promise().query(
            `SELECT * FROM cats WHERE cat_id = ? AND is_deleted = 0`,
            [id]
        );

        if (cats.length === 0) {
            return res.status(404).json({ code: 404, message: '猫咪不存在' });
        }

        res.json({
            code: 200,
            message: '获取成功',
            data: cats[0]
        });

    } catch (error) {
        console.error('获取猫咪详情错误:', error);
        res.status(500).json({ code: 500, message: '服务器错误' });
    }
});

// 管理员获取猫咪列表（分页+搜索）
app.get('/api/admin/cats', authenticateAdmin, async (req, res) => {
    try {
        const { page = 1, pageSize = 10, keyword = '' } = req.query;
        const offset = (page - 1) * pageSize;

        let whereClause = 'WHERE is_deleted = 0';
        const params = [];

        if (keyword) {
            whereClause += ' AND (cat_name LIKE ? OR breed LIKE ?)';
            params.push(`%${keyword}%`, `%${keyword}%`);
        }

        // 查询总数
        const [countResult] = await db.promise().query(
            `SELECT COUNT(*) as total FROM cats ${whereClause}`,
            params
        );

        const total = countResult[0].total;
        const totalPages = Math.ceil(total / pageSize);

        // 查询数据
        const [cats] = await db.promise().query(
            `SELECT cat_id, cat_name, breed, cat_age, cat_gender,
                    is_neutered, vaccination, personality, primary_photo,
                    adoption_status, created_time
             FROM cats ${whereClause}
             ORDER BY created_time DESC
             LIMIT ? OFFSET ?`,
            [...params, parseInt(pageSize), offset]
        );

        res.json({
            code: 200,
            message: '获取成功',
            data: {
                list: cats,
                pagination: {
                    page: parseInt(page),
                    pageSize: parseInt(pageSize),
                    total,
                    totalPages
                }
            }
        });

    } catch (error) {
        console.error('获取猫咪列表错误:', error);
        res.status(500).json({ code: 500, message: '服务器错误' });
    }
});

app.post('/api/admin/cats', authenticateAdmin, async (req, res) => {
    try {
        console.log('新增猫咪请求体:', req.body);

        const {
            cat_name, breed, cat_age, cat_gender,
            is_neutered, vaccination, personality, primary_photo
        } = req.body;

        // 验证必填字段
        if (!cat_name || !breed || !cat_age || !cat_gender || !is_neutered) {
            return res.status(400).json({
                code: 400,
                message: '请填写所有必填字段'
            });
        }

        // 插入新猫咪记录
        const [result] = await db.promise().query(
            `INSERT INTO cats (
                cat_name, breed, cat_age, cat_gender, is_neutered,
                vaccination, personality, primary_photo, health_status, adoption_status, created_time
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '待领养', NOW())`,
            [
                cat_name,
                breed,
                cat_age,
                cat_gender,
                is_neutered,
                vaccination || '',
                personality || '',
                primary_photo || '',
                req.body.health_status || '健康'  // 添加这行，如果没传值就用"健康"
            ]
        );

        console.log('新增成功，ID:', result.insertId);

        res.json({
            code: 200,
            message: '猫咪新增成功',
            data: { cat_id: result.insertId }
        });

    } catch (error) {
        console.error('新增猫咪错误详情:', error);
        res.status(500).json({
            code: 500,
            message: '服务器错误: ' + error.message
        });
    }
});


// 管理员更新猫咪信息
app.put('/api/admin/cats/:id', authenticateAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        console.log('更新猫咪ID:', id, '请求体:', req.body);

        // 检查猫咪是否存在
        const [existingCats] = await db.promise().query(
            'SELECT cat_id FROM cats WHERE cat_id = ? AND is_deleted = 0',
            [id]
        );

        if (existingCats.length === 0) {
            return res.status(404).json({ code: 404, message: '猫咪不存在' });
        }

        const {
            cat_name, breed, cat_age, cat_gender,
            is_neutered, vaccination, personality, primary_photo
        } = req.body;

        // 构建更新字段
        const updateFields = [];
        const params = [];

        if (cat_name !== undefined) {
            updateFields.push('cat_name = ?');
            params.push(cat_name);
        }
        if (breed !== undefined) {
            updateFields.push('breed = ?');
            params.push(breed);
        }
        if (cat_age !== undefined) {
            updateFields.push('cat_age = ?');
            params.push(cat_age);
        }
        if (cat_gender !== undefined) {
            updateFields.push('cat_gender = ?');
            params.push(cat_gender);
        }
        if (is_neutered !== undefined) {
            updateFields.push('is_neutered = ?');
            params.push(is_neutered);
        }
        if (vaccination !== undefined) {
            updateFields.push('vaccination = ?');
            params.push(vaccination);
        }
        if (personality !== undefined) {
            updateFields.push('personality = ?');
            params.push(personality);
        }
        if (primary_photo !== undefined) {
            updateFields.push('primary_photo = ?');
            params.push(primary_photo);
        }

        if (updateFields.length === 0) {
            return res.status(400).json({ code: 400, message: '没有要更新的字段' });
        }

        params.push(id);

        await db.promise().query(
            `UPDATE cats SET ${updateFields.join(', ')} WHERE cat_id = ?`,
            params
        );

        console.log('更新成功');

        res.json({
            code: 200,
            message: '猫咪信息更新成功'
        });

    } catch (error) {
        console.error('更新猫咪错误详情:', error);
        res.status(500).json({
            code: 500,
            message: '服务器错误: ' + error.message
        });
    }
});

// 管理员删除猫咪（软删除）
app.delete('/api/admin/cats/:id', authenticateAdmin, async (req, res) => {
    try {
        const { id } = req.params;

        // 检查猫咪是否存在
        const [existingCats] = await db.promise().query(
            'SELECT cat_id FROM cats WHERE cat_id = ? AND is_deleted = 0',
            [id]
        );

        if (existingCats.length === 0) {
            return res.status(404).json({ code: 404, message: '猫咪不存在' });
        }

        // 软删除：设置 is_deleted = 1
        await db.promise().query(
            'UPDATE cats SET is_deleted = 1 WHERE cat_id = ?',
            [id]
        );

        res.json({
            code: 200,
            message: '猫咪删除成功'
        });

    } catch (error) {
        console.error('删除猫咪错误:', error);
        res.status(500).json({ code: 500, message: '服务器错误' });
    }
});

// 管理员：上传猫咪图片
app.post('/api/admin/cats/upload', authenticateAdmin, upload.single('primary_photo'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ code: 400, message: '请选择要上传的图片' });
        }

        const imageUrl = `/uploads/${req.file.filename}`;

        res.json({
            code: 200,
            message: '图片上传成功',
            data: { imageUrl }
        });

    } catch (error) {
        console.error('图片上传错误:', error);
        res.status(500).json({ code: 500, message: '服务器错误' });
    }
});

/* ===== 领养相关接口 ===== */

// 提交领养申请
app.post('/api/adopt/apply', authenticateToken, async (req, res) => {
    try {
        const { cat_id, user_location, user_experience, user_motivation, user_tele } = req.body;
        const user_id = req.user.user_id;

        // 检查猫咪是否存在且可领养
        const [cats] = await db.promise().query(
            'SELECT adoption_status FROM cats WHERE cat_id = ? AND is_deleted = 0',
            [cat_id]
        );

        if (cats.length === 0) {
            return res.status(404).json({ code: 404, message: '猫咪不存在' });
        }

        if (cats[0].adoption_status !== '待领养') {
            return res.status(400).json({ code: 400, message: '该猫咪目前不可领养' });
        }

        // 检查是否已申请过（使用联合主键）
        const [existingApp] = await db.promise().query(
            'SELECT user_id FROM adopt WHERE user_id = ? AND cat_id = ?',
            [user_id, cat_id]
        );

        if (existingApp.length > 0) {
            return res.status(400).json({ code: 400, message: '您已申请过领养此猫咪' });
        }

        // 创建申请
        const [result] = await db.promise().query(
            `INSERT INTO adopt (user_id, user_tele, cat_id, user_location,
                                user_experience, user_motivation, apply_time)
             VALUES (?, ?, ?, ?, ?, ?, NOW())`,
            [user_id, user_tele || req.user.user_tele, cat_id,
                user_location, user_experience, user_motivation]
        );

        // 更新猫咪状态
        await db.promise().query(
            'UPDATE cats SET adoption_status = ? WHERE cat_id = ?',
            ['审核中', cat_id]
        );

        res.json({
            code: 200,
            message: '领养申请提交成功',
            data: { cat_id }
        });

    } catch (error) {
        console.error('提交领养申请错误:', error);
        res.status(500).json({ code: 500, message: '服务器错误' });
    }
});

// 获取用户领养记录
app.get('/api/user/adopt-records', authenticateToken, async (req, res) => {
    try {
        const user_id = req.user.user_id;

        const [records] = await db.promise().query(
            `SELECT a.*, c.cat_name, c.breed, c.primary_photo,
                    c.cat_age, c.cat_gender, c.adoption_status
             FROM adopt a
             JOIN cats c ON a.cat_id = c.cat_id
             WHERE a.user_id = ?
             ORDER BY a.apply_time DESC`,
            [user_id]
        );

        res.json({
            code: 200,
            message: '获取成功',
            data: records
        });

    } catch (error) {
        console.error('获取领养记录错误:', error);
        res.status(500).json({ code: 500, message: '服务器错误' });
    }
});

/* ===== 管理员领养审批接口 ===== */

// 管理员获取领养申请列表
// 管理员获取领养申请列表
app.get('/api/admin/adopt-applications', authenticateAdmin, async (req, res) => {
    try {
        const { status = 'all', cat_name = '', applicant = '', page = 1, pageSize = 10 } = req.query;
        let where = `WHERE 1=1`;
        const params = [];

        // 修改状态筛选逻辑
        if (status !== 'all') {
            // 对于 pending 状态，我们查找没有有效审核记录或审核记录为 null 的情况
            if (status === 'pending') {
                where += ` AND NOT EXISTS (
                    SELECT 1 FROM adopt_audit aa 
                    WHERE aa.user_id = a.user_id 
                    AND aa.cat_id = a.cat_id 
                    AND aa.is_valid = 1
                )`;
            } else {
                // 对于 approve/reject 状态，使用子查询
                where += ` AND EXISTS (
                    SELECT 1 FROM adopt_audit aa 
                    WHERE aa.user_id = a.user_id 
                    AND aa.cat_id = a.cat_id 
                    AND aa.is_valid = 1
                    AND aa.action = ?
                )`;
                params.push(status);
            }
        }

        if (cat_name) {
            where += ` AND c.cat_name LIKE ?`;
            params.push(`%${cat_name}%`);
        }

        if (applicant) {
            where += ` AND u.user_name LIKE ?`;
            params.push(`%${applicant}%`);
        }

        // 查询总数
        const [[{ total }]] = await db.promise().query(
            `SELECT COUNT(*) AS total
             FROM adopt a
                      JOIN users u ON a.user_id = u.user_id
                      JOIN cats c ON a.cat_id = c.cat_id
                 ${where}`,
            params
        );

        const offset = (page - 1) * pageSize;

        // 查询数据 - 简化查询，避免复杂子查询
        const [rows] = await db.promise().query(
            `SELECT
                 a.user_id,
                 u.user_name,
                 u.user_tele,
                 a.cat_id,
                 c.cat_name,
                 c.primary_photo,
                 c.breed,
                 c.cat_age,
                 a.user_location,
                 a.user_experience,
                 a.user_motivation,
                 a.apply_time,
                 COALESCE(
                         (SELECT aa.action
                          FROM adopt_audit aa
                          WHERE aa.user_id = a.user_id
                            AND aa.cat_id = a.cat_id
                            AND aa.is_valid = 1
                          LIMIT 1),
                         'pending'
                 ) AS status,
                 COALESCE(
                         (SELECT aa.reason
                          FROM adopt_audit aa
                          WHERE aa.user_id = a.user_id
                            AND aa.cat_id = a.cat_id
                            AND aa.is_valid = 1
                          LIMIT 1),
                         ''
                 ) AS audit_reason
             FROM adopt a
                      JOIN users u ON a.user_id = u.user_id
                      JOIN cats c ON a.cat_id = c.cat_id
                 ${where}
             ORDER BY a.apply_time DESC
             LIMIT ? OFFSET ?`,
            [...params, parseInt(pageSize), offset]
        );

        res.json({
            code: 200,
            data: {
                list: rows,
                pagination: {
                    total,
                    page: Number(page),
                    pageSize: Number(pageSize),
                    totalPages: Math.ceil(total / pageSize)
                }
            }
        });
    } catch (e) {
        console.error('获取申请列表错误:', e);
        res.status(500).json({ code: 500, message: '服务器错误: ' + e.message });
    }
});

// ===== 管理员获取单个领养申请详情 =====
app.get('/api/admin/adopt-application', authenticateAdmin, async (req, res) => {
    try {
        console.log('收到获取申请详情请求:', req.query);
        console.log('用户ID:', req.admin.admin_id);
        res.set({
            'Cache-Control': 'no-store, no-cache, must-revalidate, private',
            'Pragma': 'no-cache',
            'Expires': '0'
        });

        const { user_id, cat_id } = req.query;

        if (!user_id || !cat_id) {
            return res.status(400).json({
                code: 400,
                message: '缺少参数 user_id 或 cat_id'
            });
        }

        // 查询申请详情，关联用户、猫咪和审核信息
        const [rows] = await db.promise().query(
            `SELECT
                 a.user_id,
                 u.user_name,
                 u.user_tele,
                 a.cat_id,
                 c.cat_name,
                 c.breed,
                 c.cat_age,
                 c.cat_gender,
                 c.primary_photo,
                 a.user_location,
                 a.user_experience,
                 a.user_motivation,
                 a.apply_time,
                 IFNULL(aa.action, 'pending') AS status,
                 aa.reason AS audit_reason,
                 aa.audit_time,
                 aa.admin_id,
                 aa.created_at
             FROM adopt a
                      JOIN users u ON a.user_id = u.user_id
                      JOIN cats c ON a.cat_id = c.cat_id
                      LEFT JOIN adopt_audit aa ON aa.user_id = a.user_id
                 AND aa.cat_id = a.cat_id
                 AND aa.is_valid = 1
             WHERE a.user_id = ? AND a.cat_id = ?`,
            [user_id, cat_id]
        );

        if (rows.length === 0) {
            return res.status(404).json({
                code: 404,
                message: '申请记录不存在'
            });
        }
        console.log('查询结果:', rows);
        res.json({
            code: 200,
            message: '获取成功',
            data: rows[0]
        });

    } catch (error) {
        console.error('获取申请详情错误详情:', {
            message: error.message,
            stack: error.stack,
            query: req.query,
            admin: req.admin
        });
        res.status(500).json({
            code: 500,
            message: '服务器错误: ' + error.message
        });
    }
});
// 管理员批准领养申请
app.put('/api/admin/adopt-applications/:user_id/:cat_id/approve', authenticateAdmin, async (req, res) => {
    const { user_id, cat_id } = req.params;
    const conn = await db.promise().getConnection();
    try {
        await conn.beginTransaction();

        // 1. 先将同一用户同一猫咪的现有有效审核记录设为无效
        await conn.query(
            `UPDATE adopt_audit SET is_valid = 0
             WHERE user_id = ? AND cat_id = ? AND is_valid = 1`,
            [user_id, Number(cat_id)]
        );

        // 2. 插入新的审核记录 - audit_time 使用默认值 CURRENT_TIMESTAMP
        await conn.query(
            `INSERT INTO adopt_audit (user_id, cat_id, admin_id, action, reason, is_valid)
             VALUES (?, ?, ?, 'approve', '', 1)`,
            [user_id, Number(cat_id), req.admin.admin_id]
        );

        // 3. 更新猫咪状态
        await conn.query(
            `UPDATE cats SET adoption_status = '已领养' WHERE cat_id = ?`,
            [Number(cat_id)]
        );

        await conn.commit();
        res.json({ code: 200, message: '已通过' });
    } catch (e) {
        await conn.rollback();
        console.error('批准申请错误:', e);
        res.status(500).json({ code: 500, message: '审批失败: ' + e.message });
    } finally {
        conn.release();
    }
});

// 管理员拒绝领养申请
app.put('/api/admin/adopt-applications/:user_id/:cat_id/reject', authenticateAdmin, async (req, res) => {
    const { user_id, cat_id } = req.params;
    const { reason } = req.body;

    if (!reason || !reason.trim()) {
        return res.status(400).json({ code: 400, message: '请填写驳回理由' });
    }

    const conn = await db.promise().getConnection();
    try {
        await conn.beginTransaction();

        // 1. 先将同一用户同一猫咪的现有有效审核记录设为无效
        await conn.query(
            `UPDATE adopt_audit SET is_valid = 0
             WHERE user_id = ? AND cat_id = ? AND is_valid = 1`,
            [user_id, Number(cat_id)]
        );

        // 2. 插入新的审核记录 - audit_time 使用默认值 CURRENT_TIMESTAMP
        await conn.query(
            `INSERT INTO adopt_audit (user_id, cat_id, admin_id, action, reason, is_valid)
             VALUES (?, ?, ?, 'reject', ?, 1)`,
            [user_id, Number(cat_id), req.admin.admin_id, reason.trim()]
        );

        // 3. 更新猫咪状态
        await conn.query(
            `UPDATE cats SET adoption_status = '待领养' WHERE cat_id = ?`,
            [Number(cat_id)]
        );

        await conn.commit();
        res.json({ code: 200, message: '已拒绝' });
    } catch (e) {
        await conn.rollback();
        console.error('拒绝申请错误:', e);
        res.status(500).json({ code: 500, message: '驳回失败: ' + e.message });
    } finally {
        conn.release();
    }
});

/* ===== 猫咪故事/港湾接口 ===== */

// 获取已领养猫咪故事
app.get('/api/cats/stories', async (req, res) => {
    try {
        const { page = 1, pageSize = 8, keyword = '' } = req.query;
        const offset = (page - 1) * pageSize;

        // 构建查询条件
        let whereClause = 'WHERE adoption_status = "已领养" AND is_deleted = 0';
        const params = [];

        if (keyword) {
            whereClause += ' AND (cat_name LIKE ? OR breed LIKE ?)';
            params.push(`%${keyword}%`, `%${keyword}%`);
        }

        // 查询总数
        const [countResult] = await db.promise().query(
            `SELECT COUNT(*) as total FROM cats ${whereClause}`,
            params
        );

        const total = countResult[0].total;
        const totalPages = Math.ceil(total / pageSize);

        // 查询数据，关联adopt表获取领养人信息
        const [stories] = await db.promise().query(
            `SELECT c.*, 
                    a.user_id, a.user_tele, a.apply_time,
                    u.user_name as adopter_name
             FROM cats c
             LEFT JOIN adopt a ON c.cat_id = a.cat_id
             LEFT JOIN users u ON a.user_id = u.user_id
             ${whereClause}
             ORDER BY a.apply_time DESC
             LIMIT ? OFFSET ?`,
            [...params, parseInt(pageSize), offset]
        );

        // 如果没找到数据，返回空数组而不是错误
        res.json({
            code: 200,
            message: stories.length > 0 ? '获取成功' : '暂无数据',
            data: {
                list: stories,
                pagination: {
                    page: parseInt(page),
                    pageSize: parseInt(pageSize),
                    total,
                    totalPages
                }
            }
        });

    } catch (error) {
        console.error('获取猫咪故事错误:', error);
        res.status(500).json({
            code: 500,
            message: '服务器错误',
            data: {
                list: [],
                pagination: {
                    page: 1,
                    pageSize: 8,
                    total: 0,
                    totalPages: 0
                }
            }
        });
    }
});

/* ===== 收藏相关接口 ===== */

// 获取用户收藏列表
app.get('/api/favorites', authenticateToken, async (req, res) => {
    try {
        const [rows] = await db.promise().query(
            `SELECT c.* 
       FROM favorites f
       JOIN cats c ON f.cat_id = c.cat_id
       WHERE f.user_id = ? AND c.is_deleted = 0`,
            [req.user.user_id]
        );
        res.json({ code: 200, message: 'ok', data: rows });
    } catch (e) {
        console.error(e);
        res.status(500).json({ code: 500, message: '服务器错误' });
    }
});

// 添加收藏
app.post('/api/favorites', authenticateToken, async (req, res) => {
    const { cat_id } = req.body;
    try {
        await db.promise().query(
            'INSERT INTO favorites (user_id, cat_id) VALUES (?, ?)',
            [req.user.user_id, cat_id]
        );
        res.json({ code: 200, message: '收藏成功' });
    } catch (e) {
        if (e.code === 'ER_DUP_ENTRY') return res.status(400).json({ code: 400, message: '已收藏过' });
        res.status(500).json({ code: 500, message: '服务器错误' });
    }
});

// 取消收藏
app.delete('/api/favorites/:cat_id', authenticateToken, async (req, res) => {
    const { cat_id } = req.params;
    try {
        await db.promise().query(
            'DELETE FROM favorites WHERE user_id = ? AND cat_id = ?',
            [req.user.user_id, cat_id]
        );
        res.json({ code: 200, message: '已取消收藏' });
    } catch (e) {
        res.status(500).json({ code: 500, message: '服务器错误' });
    }
});

// 404处理
app.use((req, res) => {
    res.status(404).json({ code: 404, message: 'API不存在' });
});

// 错误处理
app.use((err, req, res, next) => {
    console.error('服务器错误:', err);
    res.status(500).json({
        code: 500,
        message: process.env.NODE_ENV === 'development' ? err.message : '服务器内部错误'
    });
});

// 启动服务器
app.listen(PORT, () => {
    console.log(`服务器运行在 http://localhost:${PORT}`);
    console.log(`API文档: http://localhost:${PORT}/api-docs`);
});