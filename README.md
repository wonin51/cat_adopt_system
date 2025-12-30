# 猫咪领养管理系统

一个完整的猫咪领养管理系统，包括用户前端和管理后台，致力于为流浪猫咪寻找温暖的家。

## 功能特性

### 用户端

- **个人信息管理**：注册、登录、个人资料管理、修改密码
- **猫咪浏览**：分页浏览、多条件筛选（品种、年龄、性别、状态）
- **领养申请**：在线提交领养申请，查看申请状态

### 管理后台

- **管理员登录**：独立的权限管理系统
- **猫咪管理**：添加、编辑、删除猫咪信息
- **领养申请管理**：查看、审批、驳回领养申请

### 环境要求

- **Node.js** 18+
- **MySQL** 8.0+
- **npm**

### 1. 数据库配置

#### 创建数据库

```快速开始
CREATE DATABASE catweb DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE catweb;
```

#### 创建数据表

在MYSQL界面，运行  SQL语句.txt  里面的语句建表

#### 插入数据

在MYSQL界面，运行  SQL插入数据.txt  里面的语句建表

#### 转换为哈希值

在终端进入backend子目录，运行命令
```
node .\hash-passwords.js
node .\hashAdmin.js 
```

#### 创建 `.env` 文件

在项目根目录创建 `.env` 文件：

```env
# 数据库配置
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=123456
DB_NAME=catweb

# JWT配置
JWT_SECRET=cat_adoption_secret_2024_change_this_in_production

# 服务器配置
PORT=3000
NODE_ENV=development
```

### 3. 安装依赖

```bash
npm install
```

安装所需包：

```bash
npm install express mysql2 cors bcryptjs jsonwebtoken multer dotenv
```

### 4. 启动服务器

```bash
node server.js
```

控制台输出：

```
服务器运行在 http://localhost:3000
API基础URL: http://localhost:3000/api
```

### 5. 访问系统

#### 用户端

1. 打开 `http://localhost:63342`（或前端服务地址）
2. 访问 `login.html` 用户登录
3. 访问 `register.html` 用户注册

#### 管理后台

1. 访问 `http://localhost:63342/cat_manage.html`
2. 使用管理员账号登录：
   - 用户名：`admin001`
   - 密码：`admin@123`

## 技术栈

### 前端技术

- **HTML5** + **CSS3** + **原生JavaScript**
- **Font Awesome** 图标库
- **响应式设计**，支持移动端

### 后端技术

- **Node.js** + **Express.js** 服务器框架
- **MySQL** 数据库
- **JWT** 令牌认证
- **bcrypt** 密码加密
- **multer** 文件上传

### 核心特性

- **RESTful API** 设计
- **软删除机制**（数据可恢复）
- **Token认证**，权限控制
- **文件上传**，支持图片上传
- **分页查询**，支持多条件筛选


**🐾 让每一只猫咪都有温暖的家！** 🐾
