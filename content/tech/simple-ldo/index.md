---
title: "极简 3.3 V 稳压板"
date: 2026-10-31T12:00:00+08:00
summary: "一块用 TLV75533 把 USB Type-C 的 5 V 转成 3.3 V 的双层练习板。早期版已打样，当前版等待上电复测。"
featured: true
weight: 10
technologies: ["KiCad", "PCB", "LDO"]
projectStatus: "早期版已打样"
preview: "board-render.webp"
previewAlt: "KiCad 生成的当前稳压板裸 PCB 渲染"
previewCaption: "当前版 PCB 渲染 · 非实物照片"
ShowToc: false
ShowComments: false
---

这是一块 20 × 9 mm 的双层练习板，用来给低压开发板或传感器提供一路 3.3 V。设计用 TLV75533 固定输出 LDO，把 Type-C 的 5 V 引到稳压器，输入和输出各有一颗 10 μF 陶瓷电容。

![KiCad 生成的当前稳压板裸 PCB 渲染](board-render.webp)

*当前版 PCB 渲染，不是实物照片；未建模的器件未显示。*

![设计示意：从 USB Type-C 5 V 经过 TLV75533 到 3.3 V 输出](signal-flow.svg)

## 哪些已经验证

- **已完成：**早期版本已经打样。当前公开 PCB 是后续整理过的版本，不能把实物直接当作当前版的验证证据。
- **当前源文件检查：**KiCad 10.0.0 的 PCB DRC 与重建原理图 ERC 均为 0，逐针比对覆盖了 5 个器件的 23 个引脚。这是设计文件检查，不是实物测试。
- **待记录：**原打样 Gerber、实物照片，以及空载和带载的输出电压、温升。当前没有可发布的实测数值。
- **下次上电：**先确认连接器料号及 CC1/CC2 的实际接法，再用 C-to-C 线正反插验证供电，随后做空载和带载测试。

## 工程与版本

- [最新工程、BOM 与复现说明](https://github.com/whymoonbrid/whymoonbrid.embedded-practice/tree/main/pcb/Simple_LDO_Board)
- [公开 PCB 的整理基线（d15635c）](https://github.com/whymoonbrid/whymoonbrid.embedded-practice/tree/d15635c/pcb/Simple_LDO_Board)，不是原打样版本。
