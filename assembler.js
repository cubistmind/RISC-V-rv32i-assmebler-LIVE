(function () {
  "use strict";

  const $assembly = document.getElementById("assembly");
  const $machine = document.getElementById("machine");
  const $status = document.getElementById("status");

  const u32 = value => value >>> 0;
  const iType = (opcode, rd, funct3, rs1, imm) => u32((((imm & 0xfff) << 20) | (rs1 << 15) | (funct3 << 12) | (rd << 7) | opcode));
  const rType = (opcode, rd, funct3, rs1, rs2, funct7) => u32(((funct7 << 25) | (rs2 << 20) | (rs1 << 15) | (funct3 << 12) | (rd << 7) | opcode));
  const sType = (opcode, funct3, rs1, rs2, imm) => {
    const value = imm & 0xfff;
    return u32(((((value >>> 5) & 0x7f) << 25) | (rs2 << 20) | (rs1 << 15) | (funct3 << 12) | ((value & 0x1f) << 7) | opcode));
  };
  
  const uType = (opcode, rd, imm) => u32((((imm & 0xfffff) << 12) | (rd << 7) | opcode));
  const jType = (opcode, rd, imm) => {
    const value = imm & 0x1fffff;
    return u32(((((value >>> 20) & 1) << 31) | (((value >>> 1) & 0x3ff) << 21) | (((value >>> 11) & 1) << 20) | (((value >>> 12) & 0xff) << 12) | (rd << 7) | opcode));
  };
  const bType = (opcode, funct3, rs1, rs2, imm) => {
    const value = imm & 0x1fff;
    return u32(((((value >>> 12) & 1) << 31) | (((value >>> 5) & 0x3f) << 25) | (rs2 << 20) | (rs1 << 15) | (funct3 << 12) | (((value >>> 1) & 0xf) << 8) | (((value >>> 11) & 1) << 7) | opcode));
  };

  function fail(message) { throw new Error(message); }
  function parseRegister(text) {
    const match = /^x(\d+)$/i.exec(text.trim());
    if (!match) return -1;
    const value = Number(match[1]);
    return Number.isInteger(value) && value >= 0 && value <= 31 ? value : -1;
  }
  function parseImmediate(text) {
    const token = text.trim();
    if (!token) return null;
    let value;
    if (/^[+-]?0x[0-9a-f]+$/i.test(token)) {
      const negative = token[0] === "-";
      const body = token.replace(/^[+-]/, "");
      value = Number.parseInt(body, 16) * (negative ? -1 : 1);
    } else if (/^[+-]?0b[01]+$/i.test(token)) {
      const negative = token[0] === "-";
      const body = token.replace(/^[+-]/, "");
      value = Number.parseInt(body.slice(2), 2) * (negative ? -1 : 1);
    } else if (/^[+-]?\d+$/.test(token)) {
      value = Number(token);
    } else return null;
    return Number.isSafeInteger(value) && value >= -2147483648 && value <= 2147483647 ? value : null;
  }
  function parseMemory(text) {
    const match = /^\s*(.*?)\s*\(\s*(x\d+)\s*\)\s*$/i.exec(text);
    if (!match) return null;
    const imm = parseImmediate(match[1] === "" ? "0" : match[1]);
    const rs1 = parseRegister(match[2]);
    if (imm === null || rs1 < 0) return null;
    return { imm, rs1 };
  }
  function checkReg(value, name) {
    if (value < 0) fail("Invalid register " + name + ". Use x0 through x31.");
  }
  function checkRange(value, min, max, name) {
    if (value < min || value > max) fail(name + " must be between " + min + " and " + max + ".");
  }
  function checkBranch(value) {
    if (value < -4096 || value > 4094 || value % 2 !== 0) fail("Branch offset must be even and between -4096 and 4094.");
  }
  function checkJump(value) {
    if (value < -1048576 || value > 1048574 || value % 2 !== 0) fail("JAL offset must be even and between -1048576 and 1048574.");
  }
  function checkMemImm(value) { checkRange(value, -2048, 2047, "Memory immediate"); }

  function encodeInstruction(line) {
    const original = line;
    const clean = line.trim();
    const firstComma = clean.indexOf(",");
    if (firstComma < 0) fail("Expected instruction operands separated by commas.");
    const mnemonic = clean.slice(0, firstComma).trim().toLowerCase();
    const operands = clean.slice(firstComma + 1).split(",").map(part => part.trim());
    const expect = count => { if (operands.length !== count || operands.some(x => x === "")) fail("Incorrect number of operands for " + mnemonic.toUpperCase() + "."); };
    const reg = (index, name) => { const value = parseRegister(operands[index]); checkReg(value, name); return value; };
    const imm = index => { const value = parseImmediate(operands[index]); if (value === null) fail("Invalid immediate: " + operands[index]); return value; };
    let code;

    const rOps = {
      add: [0, 0x00], sub: [0, 0x20], sll: [1, 0x00], slt: [2, 0x00], sltu: [3, 0x00],
      xor: [4, 0x00], srl: [5, 0x00], sra: [5, 0x20], or: [6, 0x00], and: [7, 0x00]
    };
    if (Object.prototype.hasOwnProperty.call(rOps, mnemonic)) {
      expect(3); const rd = reg(0, "rd"), rs1 = reg(1, "rs1"), rs2 = reg(2, "rs2");
      code = rType(0x33, rd, rOps[mnemonic][0], rs1, rs2, rOps[mnemonic][1]);
    } else if (mnemonic === "addi" || mnemonic === "slti" || mnemonic === "sltiu" || mnemonic === "xori" || mnemonic === "ori" || mnemonic === "andi") {
      expect(3); const rd = reg(0, "rd"), rs1 = reg(1, "rs1"), value = imm(2); checkRange(value, -2048, 2047, "Immediate");
      const f3 = { addi: 0, slti: 2, sltiu: 3, xori: 4, ori: 6, andi: 7 }[mnemonic];
      code = iType(0x13, rd, f3, rs1, value);
    } else if (mnemonic === "slli" || mnemonic === "srli" || mnemonic === "srai") {
      expect(3); const rd = reg(0, "rd"), rs1 = reg(1, "rs1"), value = imm(2); checkRange(value, 0, 31, "Shift amount");
      const encodedImm = mnemonic === "srai" ? (0x400 | value) : value;
      code = iType(0x13, rd, mnemonic === "slli" ? 1 : 5, rs1, encodedImm);
    } else if (["lb", "lh", "lw", "lbu", "lhu", "jalr"].includes(mnemonic)) {
      expect(2); const rd = reg(0, "rd"), mem = parseMemory(operands[1]);
      if (!mem) fail("Invalid memory operand. Expected offset(x-register), for example 8(x2).");
      checkMemImm(mem.imm);
      const f3 = { lb: 0, lh: 1, lw: 2, lbu: 4, lhu: 5, jalr: 0 }[mnemonic];
      code = iType(mnemonic === "jalr" ? 0x67 : 0x03, rd, f3, mem.rs1, mem.imm);
    } else if (["sb", "sh", "sw"].includes(mnemonic)) {
      expect(2); const rs2 = reg(0, "rs2"), mem = parseMemory(operands[1]);
      if (!mem) fail("Invalid memory operand. Expected offset(x-register), for example 8(x2).");
      checkMemImm(mem.imm);
      code = sType(0x23, { sb: 0, sh: 1, sw: 2 }[mnemonic], mem.rs1, rs2, mem.imm);
    } else if (["beq", "bne", "blt", "bge", "bltu", "bgeu"].includes(mnemonic)) {
      expect(3); const rs1 = reg(0, "rs1"), rs2 = reg(1, "rs2"), value = imm(2); checkBranch(value);
      code = bType(0x63, { beq: 0, bne: 1, blt: 4, bge: 5, bltu: 6, bgeu: 7 }[mnemonic], rs1, rs2, value);
    } else if (mnemonic === "lui" || mnemonic === "auipc") {
      expect(2); const rd = reg(0, "rd"), value = imm(1); checkRange(value, -524288, 1048575, "Upper immediate");
      code = uType(mnemonic === "lui" ? 0x37 : 0x17, rd, value);
    } else if (mnemonic === "jal") {
      expect(2); const rd = reg(0, "rd"), value = imm(1); checkJump(value); code = jType(0x6f, rd, value);
    } else {
      fail("Unknown or unsupported instruction: " + mnemonic.toUpperCase());
    }
    return code.toString(16).toUpperCase().padStart(8, "0") + " //" + original.trim();
  }

  function assemble(source) {
    const lines = source.split(/\r?\n/);
    const output = [];
    for (let index = 0; index < lines.length; index++) {
      const line = lines[index];
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      try {
        output.push(encodeInstruction(trimmed));
      } catch (error) {
        throw new Error("ASSEMBLY ERROR on line " + (index + 1) + ":\n" + trimmed + "\n" + error.message);
      }
    }
    return output.join("\n");
  }

  document.getElementById("assemble").addEventListener("click", () => {
    try {
      $machine.value = assemble($assembly.value);
      $status.textContent = "Assembly conversion successful.";
      $status.className = "status success";
    } catch (error) {
      $machine.value = error.message;
      $status.textContent = "Conversion failed. Check your assembly.";
      $status.className = "status error";
    }
  });
  document.getElementById("clear").addEventListener("click", () => {
    $assembly.value = "";
    $machine.value = "";
    $status.textContent = "";
    $status.className = "status";
    $assembly.focus();
  });

  // Expose the encoder for repeatable browser-console tests.
  window.RV32IAssembler = { assemble, encodeInstruction };
})();
