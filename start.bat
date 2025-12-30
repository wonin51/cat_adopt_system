#!/bin/bash
# 启动脚本 start.sh (Linux/Mac) 或 start.bat (Windows)

echo "开始启动猫咪领养系统..."

# 检查Node.js是否已安装
if ! command -v node &> /dev/null; then
    echo "错误: Node.js 未安装，请先安装Node.js"
    exit 1
fi

# 检查npm是否已安装
if ! command -v npm &> /dev/null; then
    echo "错误: npm 未安装，请先安装Node.js"
    exit 1
fi

echo "正在安装依赖..."
cd backend
npm install

echo "正在启动后端服务器..."
npm run dev &

# 启动前端（如果使用开发服务器）
echo "后端服务器已启动，访问 http://localhost:3000"
echo "前端文件位于 http://localhost:8080 (需要额外配置)"