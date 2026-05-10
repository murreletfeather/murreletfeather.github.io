import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Download, Trash2, MousePointer2, Box, Info, Undo2, CheckCircle2, FileText, Upload } from 'lucide-react';

const App = () => {
  // 核心数据结构
  const [allVertices, setAllVertices] = useState([]); // [{x, y}] 唯一顶点列表
  const [faces, setFaces] = useState([]); // [[vIdx1, vIdx2, ...]] 面索引列表
  const [activePath, setActivePath] = useState([]); // 当前正在绘制的面（存储顶点索引）
  
  // 编辑状态
  const [gridSize, setGridSize] = useState(40);
  const [snapToGrid, setSnapToGrid] = useState(true);
  const [viewOffset, setViewOffset] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [hoveredVIdx, setHoveredVIdx] = useState(null);
  
  // 导出设置
  const [exportFileName, setExportFileName] = useState('mesh_model');
  
  const containerRef = useRef(null);
  const fileInputRef = useRef(null);
  const SNAP_DIST = 15; // 顶点吸附阈值（像素）

  // 初始化视口
  useEffect(() => {
    if (containerRef.current) {
      const { width, height } = containerRef.current.getBoundingClientRect();
      setViewOffset({ x: width / 2, y: height / 2 });
    }
  }, []);

  // 坐标转换
  const screenToLogic = (screenX, screenY) => {
    const lx = (screenX - viewOffset.x) / zoom;
    const ly = (viewOffset.y - screenY) / zoom;
    return { x: lx, y: ly };
  };

  const logicToScreen = (lx, ly) => {
    return {
      x: lx * zoom + viewOffset.x,
      y: viewOffset.y - ly * zoom
    };
  };

  // 处理鼠标移动（预览吸附）
  const handleMouseMove = (e) => {
    const rect = containerRef.current.getBoundingClientRect();
    const mousePos = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    
    // 寻找最近的已有顶点
    let closestIdx = null;
    let minDist = SNAP_DIST;

    allVertices.forEach((v, idx) => {
      const sp = logicToScreen(v.x, v.y);
      const d = Math.sqrt(Math.pow(sp.x - mousePos.x, 2) + Math.pow(sp.y - mousePos.y, 2));
      if (d < minDist) {
        minDist = d;
        closestIdx = idx;
      }
    });

    setHoveredVIdx(closestIdx);
  };

  // 处理点击画布
  const handleCanvasClick = (e) => {
    const rect = containerRef.current.getBoundingClientRect();
    const screenX = e.clientX - rect.left;
    const screenY = e.clientY - rect.top;
    const logicPos = screenToLogic(screenX, screenY);

    let vIdx;

    // 1. 优先吸附已有顶点
    if (hoveredVIdx !== null) {
      vIdx = hoveredVIdx;
    } else {
      // 2. 否则创建新顶点（如果有网格吸附则应用）
      const finalPos = snapToGrid 
        ? { x: Math.round(logicPos.x / gridSize) * gridSize, y: Math.round(logicPos.y / gridSize) * gridSize }
        : logicPos;
      
      vIdx = allVertices.length;
      setAllVertices([...allVertices, finalPos]);
    }

    // 3. 处理路径逻辑
    // 如果点击了当前路径的起始点，且点数 >= 3，则闭合面
    if (activePath.length >= 3 && vIdx === activePath[0]) {
      completeFace();
      return;
    }

    // 防止重复点击同一个点
    if (activePath.length > 0 && vIdx === activePath[activePath.length - 1]) return;

    setActivePath([...activePath, vIdx]);
  };

  // 完成当前面
  const completeFace = () => {
    if (activePath.length < 3) return;
    setFaces([...faces, activePath]);
    setActivePath([]);
  };

  // 撤销上一步
  const undo = () => {
    if (activePath.length > 0) {
      setActivePath(activePath.slice(0, -1));
    } else if (faces.length > 0) {
      setFaces(faces.slice(0, -1));
    }
  };

  const clearAll = () => {
    setAllVertices([]);
    setFaces([]);
    setActivePath([]);
  };

  // 导出 OBJ
  const exportToOBJ = () => {
    if (faces.length === 0) return;

    let obj = "# Mesh exported from MeshEditor\n";
    allVertices.forEach(v => {
      obj += `v ${(v.x / 100).toFixed(4)} ${(v.y / 100).toFixed(4)} 0.0000\n`;
    });
    faces.forEach(f => {
      obj += `f ${f.map(idx => idx + 1).join(' ')}\n`;
    });

    const blob = new Blob([obj], { type: 'text/plain' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    const finalName = (exportFileName.trim() || 'mesh_model').replace(/\.[^/.]+$/, "");
    link.download = `${finalName}.obj`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  // 导入 OBJ
  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target.result;
      parseOBJ(content);
      // 清除 input 值以允许再次导入同名文件
      e.target.value = '';
    };
    reader.readAsText(file);
  };

  const parseOBJ = (text) => {
    const lines = text.split('\n');
    const newVertices = [];
    const newFaces = [];

    lines.forEach(line => {
      const parts = line.trim().split(/\s+/);
      const type = parts[0].toLowerCase();

      if (type === 'v') {
        // 解析顶点 (假设 100 像素 = 1.0 单位)
        newVertices.push({
          x: parseFloat(parts[1]) * 100,
          y: parseFloat(parts[2]) * 100
        });
      } else if (type === 'f') {
        // 解析面索引 (OBJ 是 1-based)
        const faceIndices = parts.slice(1).map(p => {
          // 处理 v/vt/vn 格式，只取第一个顶点索引
          const idx = parseInt(p.split('/')[0]);
          return idx - 1;
        }).filter(idx => !isNaN(idx));

        if (faceIndices.length >= 3) {
          newFaces.push(faceIndices);
        }
      }
    });

    if (newVertices.length > 0) {
      setAllVertices(newVertices);
      setFaces(newFaces);
      setActivePath([]); // 清空当前正在画的路径
    }
  };

  // 网格背景渲染
  const gridLines = useMemo(() => {
    if (!viewOffset.x) return null;
    const lines = [];
    const step = gridSize * zoom;
    const width = 2000;
    const height = 2000;

    for (let x = viewOffset.x % step; x < width; x += step) {
      lines.push(<line key={`v-${x}`} x1={x} y1={0} x2={x} y2="100%" stroke="#e2e8f0" />);
    }
    for (let y = viewOffset.y % step; y < height; y += step) {
      lines.push(<line key={`h-${y}`} x1={0} y1={y} x2="100%" y2={y} stroke="#e2e8f0" />);
    }
    return lines;
  }, [viewOffset, zoom, gridSize]);

  return (
    <div className="flex flex-col h-screen bg-slate-50 text-slate-900">
      <header className="bg-white border-b px-6 py-3 flex items-center justify-between z-10 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="bg-indigo-600 p-2 rounded-lg text-white">
            <Box size={24} />
          </div>
          <div>
            <h1 className="text-lg font-bold leading-none text-slate-800">高级网格编辑器</h1>
            <p className="text-xs text-slate-400 mt-1">支持多面拓扑 & 顶点复用</p>
          </div>
        </div>
        
        <div className="flex gap-2">
          <button onClick={undo} className="p-2 hover:bg-slate-100 rounded-md text-slate-600" title="撤销">
            <Undo2 size={20} />
          </button>
          <button onClick={clearAll} className="p-2 hover:bg-red-50 rounded-md text-red-500" title="清空全部">
            <Trash2 size={20} />
          </button>
          <div className="w-px h-8 bg-slate-200 mx-2" />
          
          {/* 隐藏的 File Input */}
          <input 
            type="file" 
            ref={fileInputRef} 
            onChange={handleFileChange} 
            accept=".obj" 
            className="hidden" 
          />
          
          <button 
            onClick={handleImportClick}
            className="flex items-center gap-2 px-4 py-2 rounded-lg font-semibold border border-indigo-200 text-indigo-600 hover:bg-indigo-50 transition-all"
          >
            <Upload size={18} /> 导入 .OBJ
          </button>

          <button 
            onClick={exportToOBJ}
            disabled={faces.length === 0}
            className={`flex items-center gap-2 px-5 py-2 rounded-lg font-semibold transition-all ${
              faces.length > 0 ? 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-lg' : 'bg-slate-200 text-slate-400 cursor-not-allowed'
            }`}
          >
            <Download size={18} /> 导出 .OBJ
          </button>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        <aside className="w-64 bg-white border-r p-6 space-y-8 shadow-inner overflow-y-auto">
          <section className="space-y-4">
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest">视图设置</h3>
            <div className="space-y-4">
               <label className="flex items-center justify-between cursor-pointer group">
                <span className="text-sm font-medium text-slate-600 group-hover:text-indigo-600 transition-colors">网格吸附</span>
                <input 
                  type="checkbox" checked={snapToGrid} 
                  onChange={(e) => setSnapToGrid(e.target.checked)}
                  className="w-5 h-5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
              </label>
              <div className="space-y-1">
                <div className="flex justify-between text-xs font-semibold text-slate-500">
                  <span>网格大小</span>
                  <span>{gridSize}px</span>
                </div>
                <input type="range" min="20" max="80" step="10" value={gridSize} onChange={(e) => setGridSize(Number(e.target.value))} className="w-full h-1.5 bg-slate-100 rounded-lg appearance-none accent-indigo-600" />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-xs font-semibold text-slate-500">
                  <span>缩放级别</span>
                  <span>{Math.round(zoom * 100)}%</span>
                </div>
                <input type="range" min="0.5" max="3" step="0.1" value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-full h-1.5 bg-slate-100 rounded-lg appearance-none accent-indigo-600" />
              </div>
            </div>
          </section>

          <section className="space-y-4">
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest">导出设置</h3>
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-500 flex items-center gap-1">
                <FileText size={12} /> 文件名称
              </label>
              <div className="relative">
                <input 
                  type="text" 
                  value={exportFileName}
                  onChange={(e) => setExportFileName(e.target.value)}
                  placeholder="请输入文件名"
                  className="w-full pl-3 pr-10 py-2 bg-slate-50 border border-slate-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 pointer-events-none">.obj</span>
              </div>
            </div>
          </section>

          <section className="space-y-4">
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest">统计</h3>
            <div className="grid grid-cols-2 gap-2">
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-100">
                <div className="text-xs text-slate-400">顶点数量</div>
                <div className="text-xl font-bold text-slate-700">{allVertices.length}</div>
              </div>
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-100">
                <div className="text-xs text-slate-400">面数量</div>
                <div className="text-xl font-bold text-slate-700">{faces.length}</div>
              </div>
            </div>
          </section>

          <div className="bg-indigo-50 p-4 rounded-xl border border-indigo-100">
            <div className="flex gap-2 text-indigo-700 mb-2">
              <Info size={16} />
              <span className="text-xs font-bold">建模贴士</span>
            </div>
            <ul className="text-[11px] text-indigo-600/80 space-y-2 leading-relaxed">
              <li>• 画布上点旁的数字是<strong>顶点索引(1-based)</strong>。</li>
              <li>• 导入功能会自动还原 1:100 的物理单位。</li>
              <li>• 支持导入后继续点击已有顶点进行扩充建模。</li>
            </ul>
          </div>
        </aside>

        <main 
          ref={containerRef}
          className="relative flex-1 bg-slate-100 overflow-hidden cursor-crosshair"
          onMouseMove={handleMouseMove}
          onClick={handleCanvasClick}
        >
          <svg className="w-full h-full select-none">
            {gridLines}
            <line x1="0" y1={viewOffset.y} x2="100%" y2={viewOffset.y} stroke="#cbd5e1" strokeWidth="2" />
            <line x1={viewOffset.x} y1="0" x2={viewOffset.x} y2="100%" stroke="#cbd5e1" strokeWidth="2" />

            {faces.map((f, i) => (
              <polygon
                key={`face-${i}`}
                points={f.map(vIdx => {
                  const p = allVertices[vIdx];
                  if (!p) return "0,0";
                  const sp = logicToScreen(p.x, p.y);
                  return `${sp.x},${sp.y}`;
                }).join(' ')}
                className="fill-indigo-500/20 stroke-indigo-400 stroke-1 hover:fill-indigo-500/30 transition-colors"
              />
            ))}

            {activePath.length > 0 && (
              <g>
                <polyline
                  points={activePath.map(vIdx => {
                    const p = allVertices[vIdx];
                    const sp = logicToScreen(p.x, p.y);
                    return `${sp.x},${sp.y}`;
                  }).join(' ')}
                  fill="none"
                  className="stroke-indigo-600 stroke-2"
                  strokeLinejoin="round"
                />
                {activePath.length >= 3 && hoveredVIdx === activePath[0] && (
                   <line
                    x1={logicToScreen(allVertices[activePath[activePath.length-1]].x, allVertices[activePath[activePath.length-1]].y).x}
                    y1={logicToScreen(allVertices[activePath[activePath.length-1]].x, allVertices[activePath[activePath.length-1]].y).y}
                    x2={logicToScreen(allVertices[activePath[0]].x, allVertices[activePath[0]].y).x}
                    y2={logicToScreen(allVertices[activePath[0]].x, allVertices[activePath[0]].y).y}
                    className="stroke-indigo-600 stroke-2 stroke-dashed opacity-50"
                    strokeDasharray="5,5"
                  />
                )}
              </g>
            )}

            {allVertices.map((v, i) => {
              const p = logicToScreen(v.x, v.y);
              const isActive = activePath.includes(i);
              const isStart = activePath[0] === i;
              const isHovered = hoveredVIdx === i;

              return (
                <g key={`v-group-${i}`}>
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={isHovered ? 7 : 4}
                    className={`transition-all duration-150 ${
                      isStart ? 'fill-red-500 stroke-white stroke-2' : 
                      isActive ? 'fill-indigo-600' : 
                      isHovered ? 'fill-amber-400' : 'fill-slate-400'
                    }`}
                  />
                  <text
                    x={p.x + 8}
                    y={p.y - 8}
                    className={`text-[10px] font-bold select-none pointer-events-none transition-colors ${
                      isHovered ? 'fill-amber-600 scale-110' : 'fill-slate-500'
                    }`}
                  >
                    {i + 1}
                  </text>
                </g>
              );
            })}
          </svg>

          <div className="absolute bottom-6 left-6 pointer-events-none">
            {activePath.length > 0 && (
              <div className="bg-indigo-600 text-white px-4 py-2 rounded-lg shadow-xl flex items-center gap-2 animate-bounce">
                <CheckCircle2 size={16} />
                <span className="text-sm font-medium">
                  {activePath.length < 3 ? `继续选择顶点 (${activePath.length}/3)` : `点击顶点 ${activePath[0] + 1} 闭合`}
                </span>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
};

export default App;