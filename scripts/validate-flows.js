#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const rootDir = path.resolve(__dirname, "..");
const flowsDir = path.join(rootDir, "flows");
const indexPath = path.join(rootDir, "index.html");

const errors = [];

function loadFlowFile(filePath) {
  const code = fs.readFileSync(filePath, "utf8");
  const registered = [];
  const context = {
    registerFlow(flow) {
      registered.push(flow);
    }
  };
  vm.runInNewContext(code, context, { filename: filePath });
  if (registered.length !== 1) {
    errors.push(`${path.basename(filePath)}: expected exactly 1 registerFlow(...) call, got ${registered.length}`);
    return null;
  }
  return registered[0];
}

function validateFlowObject(flow, fileName) {
  const required = ["id", "tabLabel", "title", "nodes", "edges", "scenarios"];
  for (const key of required) {
    if (!flow[key]) {
      errors.push(`${fileName}: missing required field "${key}"`);
    }
  }
  if (!Array.isArray(flow.nodes) || !Array.isArray(flow.edges) || !Array.isArray(flow.scenarios)) {
    return;
  }

  const nodeIds = new Set();
  for (const node of flow.nodes) {
    if (!node.id) {
      errors.push(`${fileName}: a node is missing "id"`);
      continue;
    }
    if (nodeIds.has(node.id)) {
      errors.push(`${fileName}: duplicate node id "${node.id}"`);
    }
    nodeIds.add(node.id);
  }

  const edgeIds = new Set();
  for (const edge of flow.edges) {
    if (!edge.id) {
      errors.push(`${fileName}: an edge is missing "id"`);
      continue;
    }
    if (edgeIds.has(edge.id)) {
      errors.push(`${fileName}: duplicate edge id "${edge.id}"`);
    }
    edgeIds.add(edge.id);

    if (!edge.d) {
      if (!edge.from || !edge.to) {
        errors.push(`${fileName}: edge "${edge.id}" must define either "d" or both "from" and "to"`);
      } else {
        if (!nodeIds.has(edge.from)) errors.push(`${fileName}: edge "${edge.id}" unknown from="${edge.from}"`);
        if (!nodeIds.has(edge.to)) errors.push(`${fileName}: edge "${edge.id}" unknown to="${edge.to}"`);
      }
    }
  }

  if (flow.scenarios.length === 0) {
    errors.push(`${fileName}: scenarios must not be empty`);
    return;
  }

  for (const scenario of flow.scenarios) {
    if (!scenario.label || !Array.isArray(scenario.steps) || scenario.steps.length === 0) {
      errors.push(`${fileName}: each scenario needs "label" and non-empty "steps"`);
      continue;
    }
    scenario.steps.forEach((step, idx) => {
      if (!step.title || !step.desc) {
        errors.push(`${fileName} [${scenario.label}] step ${idx + 1}: missing "title" or "desc"`);
      }
      for (const field of ["activeNodes", "successNodes", "errorNodes", "dimNodes"]) {
        for (const nid of step[field] || []) {
          if (!nodeIds.has(nid)) {
            errors.push(`${fileName} [${scenario.label}] step ${idx + 1}: unknown node "${nid}" in ${field}`);
          }
        }
      }
      for (const field of ["activeEdges", "successEdges", "errorEdges", "dimEdges"]) {
        for (const eid of step[field] || []) {
          if (!edgeIds.has(eid)) {
            errors.push(`${fileName} [${scenario.label}] step ${idx + 1}: unknown edge "${eid}" in ${field}`);
          }
        }
      }
    });
  }
}

const allFlowFiles = fs
  .readdirSync(flowsDir)
  .filter((f) => f.endsWith(".js"))
  .sort();

const activeFlowFiles = allFlowFiles.filter((f) => !f.startsWith("_"));
const indexHtml = fs.readFileSync(indexPath, "utf8");

const seenIds = new Set();
const summary = [];

for (const file of activeFlowFiles) {
  const fullPath = path.join(flowsDir, file);
  const flow = loadFlowFile(fullPath);
  if (!flow) continue;

  if (seenIds.has(flow.id)) {
    errors.push(`${file}: duplicate flow id "${flow.id}" across flows`);
  }
  seenIds.add(flow.id);

  validateFlowObject(flow, file);

  const scriptTag = `src="flows/${file}"`;
  if (!indexHtml.includes(scriptTag)) {
    errors.push(`index.html: missing <script ${scriptTag}></script>`);
  }

  summary.push({
    file,
    id: flow.id,
    feature: flow.feature || "-",
    owner: flow.owner || "-",
    scenarios: (flow.scenarios || []).length
  });
}

// Validate _template.js too so the starter stays bug-free
const templatePath = path.join(flowsDir, "_template.js");
if (fs.existsSync(templatePath)) {
  const templateFlow = loadFlowFile(templatePath);
  if (templateFlow) validateFlowObject(templateFlow, "_template.js");
}

if (errors.length > 0) {
  console.error("Flow validation FAILED:\n" + errors.map((e) => `  - ${e}`).join("\n"));
  process.exit(1);
}

console.log("All flows validated successfully:");
console.table(summary);
