#!/usr/bin/env node
"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJS = (cb, mod) => function __require() {
  return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// node_modules/fast-xml-parser/src/util.js
var require_util = __commonJS({
  "node_modules/fast-xml-parser/src/util.js"(exports2) {
    "use strict";
    var nameStartChar = ":A-Za-z_\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u037D\\u037F-\\u1FFF\\u200C-\\u200D\\u2070-\\u218F\\u2C00-\\u2FEF\\u3001-\\uD7FF\\uF900-\\uFDCF\\uFDF0-\\uFFFD";
    var nameChar = nameStartChar + "\\-.\\d\\u00B7\\u0300-\\u036F\\u203F-\\u2040";
    var nameRegexp = "[" + nameStartChar + "][" + nameChar + "]*";
    var regexName = new RegExp("^" + nameRegexp + "$");
    var getAllMatches = function(string, regex) {
      const matches = [];
      let match = regex.exec(string);
      while (match) {
        const allmatches = [];
        allmatches.startIndex = regex.lastIndex - match[0].length;
        const len = match.length;
        for (let index = 0; index < len; index++) {
          allmatches.push(match[index]);
        }
        matches.push(allmatches);
        match = regex.exec(string);
      }
      return matches;
    };
    var isName = function(string) {
      const match = regexName.exec(string);
      return !(match === null || typeof match === "undefined");
    };
    exports2.isExist = function(v) {
      return typeof v !== "undefined";
    };
    exports2.isEmptyObject = function(obj) {
      return Object.keys(obj).length === 0;
    };
    exports2.merge = function(target, a, arrayMode) {
      if (a) {
        const keys = Object.keys(a);
        const len = keys.length;
        for (let i = 0; i < len; i++) {
          if (arrayMode === "strict") {
            target[keys[i]] = [a[keys[i]]];
          } else {
            target[keys[i]] = a[keys[i]];
          }
        }
      }
    };
    exports2.getValue = function(v) {
      if (exports2.isExist(v)) {
        return v;
      } else {
        return "";
      }
    };
    var DANGEROUS_PROPERTY_NAMES = [
      // '__proto__',
      // 'constructor',
      // 'prototype',
      "hasOwnProperty",
      "toString",
      "valueOf",
      "__defineGetter__",
      "__defineSetter__",
      "__lookupGetter__",
      "__lookupSetter__"
    ];
    var criticalProperties = ["__proto__", "constructor", "prototype"];
    exports2.isName = isName;
    exports2.getAllMatches = getAllMatches;
    exports2.nameRegexp = nameRegexp;
    exports2.DANGEROUS_PROPERTY_NAMES = DANGEROUS_PROPERTY_NAMES;
    exports2.criticalProperties = criticalProperties;
  }
});

// node_modules/fast-xml-parser/src/validator.js
var require_validator = __commonJS({
  "node_modules/fast-xml-parser/src/validator.js"(exports2) {
    "use strict";
    var util = require_util();
    var defaultOptions = {
      allowBooleanAttributes: false,
      //A tag can have attributes without any value
      unpairedTags: []
    };
    exports2.validate = function(xmlData, options) {
      options = Object.assign({}, defaultOptions, options);
      const tags = [];
      let tagFound = false;
      let reachedRoot = false;
      if (xmlData[0] === "\uFEFF") {
        xmlData = xmlData.substr(1);
      }
      for (let i = 0; i < xmlData.length; i++) {
        if (xmlData[i] === "<" && xmlData[i + 1] === "?") {
          i += 2;
          i = readPI(xmlData, i);
          if (i.err) return i;
        } else if (xmlData[i] === "<") {
          let tagStartPos = i;
          i++;
          if (xmlData[i] === "!") {
            i = readCommentAndCDATA(xmlData, i);
            continue;
          } else {
            let closingTag = false;
            if (xmlData[i] === "/") {
              closingTag = true;
              i++;
            }
            let tagName = "";
            for (; i < xmlData.length && xmlData[i] !== ">" && xmlData[i] !== " " && xmlData[i] !== "	" && xmlData[i] !== "\n" && xmlData[i] !== "\r"; i++) {
              tagName += xmlData[i];
            }
            tagName = tagName.trim();
            if (tagName[tagName.length - 1] === "/") {
              tagName = tagName.substring(0, tagName.length - 1);
              i--;
            }
            if (!validateTagName(tagName)) {
              let msg;
              if (tagName.trim().length === 0) {
                msg = "Invalid space after '<'.";
              } else {
                msg = "Tag '" + tagName + "' is an invalid name.";
              }
              return getErrorObject("InvalidTag", msg, getLineNumberForPosition(xmlData, i));
            }
            const result = readAttributeStr(xmlData, i);
            if (result === false) {
              return getErrorObject("InvalidAttr", "Attributes for '" + tagName + "' have open quote.", getLineNumberForPosition(xmlData, i));
            }
            let attrStr = result.value;
            i = result.index;
            if (attrStr[attrStr.length - 1] === "/") {
              const attrStrStart = i - attrStr.length;
              attrStr = attrStr.substring(0, attrStr.length - 1);
              const isValid = validateAttributeString(attrStr, options);
              if (isValid === true) {
                tagFound = true;
              } else {
                return getErrorObject(isValid.err.code, isValid.err.msg, getLineNumberForPosition(xmlData, attrStrStart + isValid.err.line));
              }
            } else if (closingTag) {
              if (!result.tagClosed) {
                return getErrorObject("InvalidTag", "Closing tag '" + tagName + "' doesn't have proper closing.", getLineNumberForPosition(xmlData, i));
              } else if (attrStr.trim().length > 0) {
                return getErrorObject("InvalidTag", "Closing tag '" + tagName + "' can't have attributes or invalid starting.", getLineNumberForPosition(xmlData, tagStartPos));
              } else if (tags.length === 0) {
                return getErrorObject("InvalidTag", "Closing tag '" + tagName + "' has not been opened.", getLineNumberForPosition(xmlData, tagStartPos));
              } else {
                const otg = tags.pop();
                if (tagName !== otg.tagName) {
                  let openPos = getLineNumberForPosition(xmlData, otg.tagStartPos);
                  return getErrorObject(
                    "InvalidTag",
                    "Expected closing tag '" + otg.tagName + "' (opened in line " + openPos.line + ", col " + openPos.col + ") instead of closing tag '" + tagName + "'.",
                    getLineNumberForPosition(xmlData, tagStartPos)
                  );
                }
                if (tags.length == 0) {
                  reachedRoot = true;
                }
              }
            } else {
              const isValid = validateAttributeString(attrStr, options);
              if (isValid !== true) {
                return getErrorObject(isValid.err.code, isValid.err.msg, getLineNumberForPosition(xmlData, i - attrStr.length + isValid.err.line));
              }
              if (reachedRoot === true) {
                return getErrorObject("InvalidXml", "Multiple possible root nodes found.", getLineNumberForPosition(xmlData, i));
              } else if (options.unpairedTags.indexOf(tagName) !== -1) {
              } else {
                tags.push({ tagName, tagStartPos });
              }
              tagFound = true;
            }
            for (i++; i < xmlData.length; i++) {
              if (xmlData[i] === "<") {
                if (xmlData[i + 1] === "!") {
                  i++;
                  i = readCommentAndCDATA(xmlData, i);
                  continue;
                } else if (xmlData[i + 1] === "?") {
                  i = readPI(xmlData, ++i);
                  if (i.err) return i;
                } else {
                  break;
                }
              } else if (xmlData[i] === "&") {
                const afterAmp = validateAmpersand(xmlData, i);
                if (afterAmp == -1)
                  return getErrorObject("InvalidChar", "char '&' is not expected.", getLineNumberForPosition(xmlData, i));
                i = afterAmp;
              } else {
                if (reachedRoot === true && !isWhiteSpace(xmlData[i])) {
                  return getErrorObject("InvalidXml", "Extra text at the end", getLineNumberForPosition(xmlData, i));
                }
              }
            }
            if (xmlData[i] === "<") {
              i--;
            }
          }
        } else {
          if (isWhiteSpace(xmlData[i])) {
            continue;
          }
          return getErrorObject("InvalidChar", "char '" + xmlData[i] + "' is not expected.", getLineNumberForPosition(xmlData, i));
        }
      }
      if (!tagFound) {
        return getErrorObject("InvalidXml", "Start tag expected.", 1);
      } else if (tags.length == 1) {
        return getErrorObject("InvalidTag", "Unclosed tag '" + tags[0].tagName + "'.", getLineNumberForPosition(xmlData, tags[0].tagStartPos));
      } else if (tags.length > 0) {
        return getErrorObject("InvalidXml", "Invalid '" + JSON.stringify(tags.map((t) => t.tagName), null, 4).replace(/\r?\n/g, "") + "' found.", { line: 1, col: 1 });
      }
      return true;
    };
    function isWhiteSpace(char) {
      return char === " " || char === "	" || char === "\n" || char === "\r";
    }
    function readPI(xmlData, i) {
      const start = i;
      for (; i < xmlData.length; i++) {
        if (xmlData[i] == "?" || xmlData[i] == " ") {
          const tagname = xmlData.substr(start, i - start);
          if (i > 5 && tagname === "xml") {
            return getErrorObject("InvalidXml", "XML declaration allowed only at the start of the document.", getLineNumberForPosition(xmlData, i));
          } else if (xmlData[i] == "?" && xmlData[i + 1] == ">") {
            i++;
            break;
          } else {
            continue;
          }
        }
      }
      return i;
    }
    function readCommentAndCDATA(xmlData, i) {
      if (xmlData.length > i + 5 && xmlData[i + 1] === "-" && xmlData[i + 2] === "-") {
        for (i += 3; i < xmlData.length; i++) {
          if (xmlData[i] === "-" && xmlData[i + 1] === "-" && xmlData[i + 2] === ">") {
            i += 2;
            break;
          }
        }
      } else if (xmlData.length > i + 8 && xmlData[i + 1] === "D" && xmlData[i + 2] === "O" && xmlData[i + 3] === "C" && xmlData[i + 4] === "T" && xmlData[i + 5] === "Y" && xmlData[i + 6] === "P" && xmlData[i + 7] === "E") {
        let angleBracketsCount = 1;
        for (i += 8; i < xmlData.length; i++) {
          if (xmlData[i] === "<") {
            angleBracketsCount++;
          } else if (xmlData[i] === ">") {
            angleBracketsCount--;
            if (angleBracketsCount === 0) {
              break;
            }
          }
        }
      } else if (xmlData.length > i + 9 && xmlData[i + 1] === "[" && xmlData[i + 2] === "C" && xmlData[i + 3] === "D" && xmlData[i + 4] === "A" && xmlData[i + 5] === "T" && xmlData[i + 6] === "A" && xmlData[i + 7] === "[") {
        for (i += 8; i < xmlData.length; i++) {
          if (xmlData[i] === "]" && xmlData[i + 1] === "]" && xmlData[i + 2] === ">") {
            i += 2;
            break;
          }
        }
      }
      return i;
    }
    var doubleQuote = '"';
    var singleQuote = "'";
    function readAttributeStr(xmlData, i) {
      let attrStr = "";
      let startChar = "";
      let tagClosed = false;
      for (; i < xmlData.length; i++) {
        if (xmlData[i] === doubleQuote || xmlData[i] === singleQuote) {
          if (startChar === "") {
            startChar = xmlData[i];
          } else if (startChar !== xmlData[i]) {
          } else {
            startChar = "";
          }
        } else if (xmlData[i] === ">") {
          if (startChar === "") {
            tagClosed = true;
            break;
          }
        }
        attrStr += xmlData[i];
      }
      if (startChar !== "") {
        return false;
      }
      return {
        value: attrStr,
        index: i,
        tagClosed
      };
    }
    var validAttrStrRegxp = new RegExp(`(\\s*)([^\\s=]+)(\\s*=)?(\\s*(['"])(([\\s\\S])*?)\\5)?`, "g");
    function validateAttributeString(attrStr, options) {
      const matches = util.getAllMatches(attrStr, validAttrStrRegxp);
      const attrNames = {};
      for (let i = 0; i < matches.length; i++) {
        if (matches[i][1].length === 0) {
          return getErrorObject("InvalidAttr", "Attribute '" + matches[i][2] + "' has no space in starting.", getPositionFromMatch(matches[i]));
        } else if (matches[i][3] !== void 0 && matches[i][4] === void 0) {
          return getErrorObject("InvalidAttr", "Attribute '" + matches[i][2] + "' is without value.", getPositionFromMatch(matches[i]));
        } else if (matches[i][3] === void 0 && !options.allowBooleanAttributes) {
          return getErrorObject("InvalidAttr", "boolean attribute '" + matches[i][2] + "' is not allowed.", getPositionFromMatch(matches[i]));
        }
        const attrName = matches[i][2];
        if (!validateAttrName(attrName)) {
          return getErrorObject("InvalidAttr", "Attribute '" + attrName + "' is an invalid name.", getPositionFromMatch(matches[i]));
        }
        if (!attrNames.hasOwnProperty(attrName)) {
          attrNames[attrName] = 1;
        } else {
          return getErrorObject("InvalidAttr", "Attribute '" + attrName + "' is repeated.", getPositionFromMatch(matches[i]));
        }
      }
      return true;
    }
    function validateNumberAmpersand(xmlData, i) {
      let re = /\d/;
      if (xmlData[i] === "x") {
        i++;
        re = /[\da-fA-F]/;
      }
      for (; i < xmlData.length; i++) {
        if (xmlData[i] === ";")
          return i;
        if (!xmlData[i].match(re))
          break;
      }
      return -1;
    }
    function validateAmpersand(xmlData, i) {
      i++;
      if (xmlData[i] === ";")
        return -1;
      if (xmlData[i] === "#") {
        i++;
        return validateNumberAmpersand(xmlData, i);
      }
      let count = 0;
      for (; i < xmlData.length; i++, count++) {
        if (xmlData[i].match(/\w/) && count < 20)
          continue;
        if (xmlData[i] === ";")
          break;
        return -1;
      }
      return i;
    }
    function getErrorObject(code, message, lineNumber) {
      return {
        err: {
          code,
          msg: message,
          line: lineNumber.line || lineNumber,
          col: lineNumber.col
        }
      };
    }
    function validateAttrName(attrName) {
      return util.isName(attrName);
    }
    function validateTagName(tagname) {
      return util.isName(tagname);
    }
    function getLineNumberForPosition(xmlData, index) {
      const lines = xmlData.substring(0, index).split(/\r?\n/);
      return {
        line: lines.length,
        // column number is last line's length + 1, because column numbering starts at 1:
        col: lines[lines.length - 1].length + 1
      };
    }
    function getPositionFromMatch(match) {
      return match.startIndex + match[1].length;
    }
  }
});

// node_modules/fast-xml-parser/src/xmlparser/OptionsBuilder.js
var require_OptionsBuilder = __commonJS({
  "node_modules/fast-xml-parser/src/xmlparser/OptionsBuilder.js"(exports2) {
    var { DANGEROUS_PROPERTY_NAMES, criticalProperties } = require_util();
    var defaultOnDangerousProperty = (name) => {
      if (DANGEROUS_PROPERTY_NAMES.includes(name)) {
        return "__" + name;
      }
      return name;
    };
    var defaultOptions = {
      preserveOrder: false,
      attributeNamePrefix: "@_",
      attributesGroupName: false,
      textNodeName: "#text",
      ignoreAttributes: true,
      removeNSPrefix: false,
      // remove NS from tag name or attribute name if true
      allowBooleanAttributes: false,
      //a tag can have attributes without any value
      //ignoreRootElement : false,
      parseTagValue: true,
      parseAttributeValue: false,
      trimValues: true,
      //Trim string values of tag and attributes
      cdataPropName: false,
      numberParseOptions: {
        hex: true,
        leadingZeros: true,
        eNotation: true
      },
      tagValueProcessor: function(tagName, val) {
        return val;
      },
      attributeValueProcessor: function(attrName, val) {
        return val;
      },
      stopNodes: [],
      //nested tags will not be parsed even for errors
      alwaysCreateTextNode: false,
      isArray: () => false,
      commentPropName: false,
      unpairedTags: [],
      processEntities: true,
      htmlEntities: false,
      ignoreDeclaration: false,
      ignorePiTags: false,
      transformTagName: false,
      transformAttributeName: false,
      updateTag: function(tagName, jPath, attrs) {
        return tagName;
      },
      // skipEmptyListItem: false
      captureMetaData: false,
      maxNestedTags: 100,
      strictReservedNames: true,
      onDangerousProperty: defaultOnDangerousProperty
    };
    function validatePropertyName(propertyName, optionName) {
      if (typeof propertyName !== "string") {
        return;
      }
      const normalized = propertyName.toLowerCase();
      if (DANGEROUS_PROPERTY_NAMES.some((dangerous) => normalized === dangerous.toLowerCase())) {
        throw new Error(
          `[SECURITY] Invalid ${optionName}: "${propertyName}" is a reserved JavaScript keyword that could cause prototype pollution`
        );
      }
      if (criticalProperties.some((dangerous) => normalized === dangerous.toLowerCase())) {
        throw new Error(
          `[SECURITY] Invalid ${optionName}: "${propertyName}" is a reserved JavaScript keyword that could cause prototype pollution`
        );
      }
    }
    function normalizeProcessEntities(value) {
      if (typeof value === "boolean") {
        return {
          enabled: value,
          // true or false
          maxEntitySize: 1e4,
          maxExpansionDepth: 10,
          maxTotalExpansions: 1e3,
          maxExpandedLength: 1e5,
          allowedTags: null,
          tagFilter: null
        };
      }
      if (typeof value === "object" && value !== null) {
        return {
          enabled: value.enabled !== false,
          maxEntitySize: Math.max(1, value.maxEntitySize ?? 1e4),
          maxExpansionDepth: Math.max(1, value.maxExpansionDepth ?? 1e4),
          maxTotalExpansions: Math.max(1, value.maxTotalExpansions ?? Infinity),
          maxExpandedLength: Math.max(1, value.maxExpandedLength ?? 1e5),
          maxEntityCount: Math.max(1, value.maxEntityCount ?? 1e3),
          allowedTags: value.allowedTags ?? null,
          tagFilter: value.tagFilter ?? null
        };
      }
      return normalizeProcessEntities(true);
    }
    var buildOptions = function(options) {
      const built = Object.assign({}, defaultOptions, options);
      const propertyNameOptions = [
        { value: built.attributeNamePrefix, name: "attributeNamePrefix" },
        { value: built.attributesGroupName, name: "attributesGroupName" },
        { value: built.textNodeName, name: "textNodeName" },
        { value: built.cdataPropName, name: "cdataPropName" },
        { value: built.commentPropName, name: "commentPropName" }
      ];
      for (const { value, name } of propertyNameOptions) {
        if (value) {
          validatePropertyName(value, name);
        }
      }
      if (built.onDangerousProperty === null) {
        built.onDangerousProperty = defaultOnDangerousProperty;
      }
      built.processEntities = normalizeProcessEntities(built.processEntities);
      return built;
    };
    exports2.buildOptions = buildOptions;
    exports2.defaultOptions = defaultOptions;
  }
});

// node_modules/fast-xml-parser/src/xmlparser/xmlNode.js
var require_xmlNode = __commonJS({
  "node_modules/fast-xml-parser/src/xmlparser/xmlNode.js"(exports2, module2) {
    "use strict";
    var XmlNode = class {
      constructor(tagname) {
        this.tagname = tagname;
        this.child = [];
        this[":@"] = {};
      }
      add(key, val) {
        if (key === "__proto__") key = "#__proto__";
        this.child.push({ [key]: val });
      }
      addChild(node) {
        if (node.tagname === "__proto__") node.tagname = "#__proto__";
        if (node[":@"] && Object.keys(node[":@"]).length > 0) {
          this.child.push({ [node.tagname]: node.child, [":@"]: node[":@"] });
        } else {
          this.child.push({ [node.tagname]: node.child });
        }
      }
    };
    module2.exports = XmlNode;
  }
});

// node_modules/fast-xml-parser/src/xmlparser/DocTypeReader.js
var require_DocTypeReader = __commonJS({
  "node_modules/fast-xml-parser/src/xmlparser/DocTypeReader.js"(exports2, module2) {
    var util = require_util();
    var DocTypeReader = class {
      constructor(options) {
        this.suppressValidationErr = !options;
        this.options = options || {};
      }
      readDocType(xmlData, i) {
        const entities = /* @__PURE__ */ Object.create(null);
        let entityCount = 0;
        if (xmlData[i + 3] === "O" && xmlData[i + 4] === "C" && xmlData[i + 5] === "T" && xmlData[i + 6] === "Y" && xmlData[i + 7] === "P" && xmlData[i + 8] === "E") {
          i = i + 9;
          let angleBracketsCount = 1;
          let hasBody = false, comment = false;
          let exp = "";
          for (; i < xmlData.length; i++) {
            if (xmlData[i] === "<" && !comment) {
              if (hasBody && hasSeq(xmlData, "!ENTITY", i)) {
                i += 7;
                let entityName, val;
                [entityName, val, i] = this.readEntityExp(xmlData, i + 1, this.suppressValidationErr);
                if (val.indexOf("&") === -1) {
                  if (this.options.enabled !== false && this.options.maxEntityCount != null && entityCount >= this.options.maxEntityCount) {
                    throw new Error(
                      `Entity count (${entityCount + 1}) exceeds maximum allowed (${this.options.maxEntityCount})`
                    );
                  }
                  const escaped = entityName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
                  entities[entityName] = {
                    regx: RegExp(`&${escaped};`, "g"),
                    val
                  };
                  entityCount++;
                }
              } else if (hasBody && hasSeq(xmlData, "!ELEMENT", i)) {
                i += 8;
                const { index } = this.readElementExp(xmlData, i + 1);
                i = index;
              } else if (hasBody && hasSeq(xmlData, "!ATTLIST", i)) {
                i += 8;
              } else if (hasBody && hasSeq(xmlData, "!NOTATION", i)) {
                i += 9;
                const { index } = this.readNotationExp(xmlData, i + 1, this.suppressValidationErr);
                i = index;
              } else if (hasSeq(xmlData, "!--", i)) {
                comment = true;
              } else {
                throw new Error(`Invalid DOCTYPE`);
              }
              angleBracketsCount++;
              exp = "";
            } else if (xmlData[i] === ">") {
              if (comment) {
                if (xmlData[i - 1] === "-" && xmlData[i - 2] === "-") {
                  comment = false;
                  angleBracketsCount--;
                }
              } else {
                angleBracketsCount--;
              }
              if (angleBracketsCount === 0) {
                break;
              }
            } else if (xmlData[i] === "[") {
              hasBody = true;
            } else {
              exp += xmlData[i];
            }
          }
          if (angleBracketsCount !== 0) {
            throw new Error(`Unclosed DOCTYPE`);
          }
        } else {
          throw new Error(`Invalid Tag instead of DOCTYPE`);
        }
        return { entities, i };
      }
      readEntityExp(xmlData, i) {
        i = skipWhitespace(xmlData, i);
        let entityName = "";
        while (i < xmlData.length && !/\s/.test(xmlData[i]) && xmlData[i] !== '"' && xmlData[i] !== "'") {
          entityName += xmlData[i];
          i++;
        }
        validateEntityName(entityName);
        i = skipWhitespace(xmlData, i);
        if (!this.suppressValidationErr) {
          if (xmlData.substring(i, i + 6).toUpperCase() === "SYSTEM") {
            throw new Error("External entities are not supported");
          } else if (xmlData[i] === "%") {
            throw new Error("Parameter entities are not supported");
          }
        }
        let entityValue = "";
        [i, entityValue] = this.readIdentifierVal(xmlData, i, "entity");
        if (this.options.enabled !== false && this.options.maxEntitySize != null && entityValue.length > this.options.maxEntitySize) {
          throw new Error(
            `Entity "${entityName}" size (${entityValue.length}) exceeds maximum allowed size (${this.options.maxEntitySize})`
          );
        }
        i--;
        return [entityName, entityValue, i];
      }
      readNotationExp(xmlData, i) {
        i = skipWhitespace(xmlData, i);
        let notationName = "";
        while (i < xmlData.length && !/\s/.test(xmlData[i])) {
          notationName += xmlData[i];
          i++;
        }
        !this.suppressValidationErr && validateEntityName(notationName);
        i = skipWhitespace(xmlData, i);
        const identifierType = xmlData.substring(i, i + 6).toUpperCase();
        if (!this.suppressValidationErr && identifierType !== "SYSTEM" && identifierType !== "PUBLIC") {
          throw new Error(`Expected SYSTEM or PUBLIC, found "${identifierType}"`);
        }
        i += identifierType.length;
        i = skipWhitespace(xmlData, i);
        let publicIdentifier = null;
        let systemIdentifier = null;
        if (identifierType === "PUBLIC") {
          [i, publicIdentifier] = this.readIdentifierVal(xmlData, i, "publicIdentifier");
          i = skipWhitespace(xmlData, i);
          if (xmlData[i] === '"' || xmlData[i] === "'") {
            [i, systemIdentifier] = this.readIdentifierVal(xmlData, i, "systemIdentifier");
          }
        } else if (identifierType === "SYSTEM") {
          [i, systemIdentifier] = this.readIdentifierVal(xmlData, i, "systemIdentifier");
          if (!this.suppressValidationErr && !systemIdentifier) {
            throw new Error("Missing mandatory system identifier for SYSTEM notation");
          }
        }
        return { notationName, publicIdentifier, systemIdentifier, index: --i };
      }
      readIdentifierVal(xmlData, i, type) {
        let identifierVal = "";
        const startChar = xmlData[i];
        if (startChar !== '"' && startChar !== "'") {
          throw new Error(`Expected quoted string, found "${startChar}"`);
        }
        i++;
        while (i < xmlData.length && xmlData[i] !== startChar) {
          identifierVal += xmlData[i];
          i++;
        }
        if (xmlData[i] !== startChar) {
          throw new Error(`Unterminated ${type} value`);
        }
        i++;
        return [i, identifierVal];
      }
      readElementExp(xmlData, i) {
        i = skipWhitespace(xmlData, i);
        let elementName = "";
        while (i < xmlData.length && !/\s/.test(xmlData[i])) {
          elementName += xmlData[i];
          i++;
        }
        if (!this.suppressValidationErr && !util.isName(elementName)) {
          throw new Error(`Invalid element name: "${elementName}"`);
        }
        i = skipWhitespace(xmlData, i);
        let contentModel = "";
        if (xmlData[i] === "E" && hasSeq(xmlData, "MPTY", i)) {
          i += 4;
        } else if (xmlData[i] === "A" && hasSeq(xmlData, "NY", i)) {
          i += 2;
        } else if (xmlData[i] === "(") {
          i++;
          while (i < xmlData.length && xmlData[i] !== ")") {
            contentModel += xmlData[i];
            i++;
          }
          if (xmlData[i] !== ")") {
            throw new Error("Unterminated content model");
          }
        } else if (!this.suppressValidationErr) {
          throw new Error(`Invalid Element Expression, found "${xmlData[i]}"`);
        }
        return {
          elementName,
          contentModel: contentModel.trim(),
          index: i
        };
      }
      readAttlistExp(xmlData, i) {
        i = skipWhitespace(xmlData, i);
        let elementName = "";
        while (i < xmlData.length && !/\s/.test(xmlData[i])) {
          elementName += xmlData[i];
          i++;
        }
        validateEntityName(elementName);
        i = skipWhitespace(xmlData, i);
        let attributeName = "";
        while (i < xmlData.length && !/\s/.test(xmlData[i])) {
          attributeName += xmlData[i];
          i++;
        }
        if (!validateEntityName(attributeName)) {
          throw new Error(`Invalid attribute name: "${attributeName}"`);
        }
        i = skipWhitespace(xmlData, i);
        let attributeType = "";
        if (xmlData.substring(i, i + 8).toUpperCase() === "NOTATION") {
          attributeType = "NOTATION";
          i += 8;
          i = skipWhitespace(xmlData, i);
          if (xmlData[i] !== "(") {
            throw new Error(`Expected '(', found "${xmlData[i]}"`);
          }
          i++;
          let allowedNotations = [];
          while (i < xmlData.length && xmlData[i] !== ")") {
            let notation = "";
            while (i < xmlData.length && xmlData[i] !== "|" && xmlData[i] !== ")") {
              notation += xmlData[i];
              i++;
            }
            notation = notation.trim();
            if (!validateEntityName(notation)) {
              throw new Error(`Invalid notation name: "${notation}"`);
            }
            allowedNotations.push(notation);
            if (xmlData[i] === "|") {
              i++;
              i = skipWhitespace(xmlData, i);
            }
          }
          if (xmlData[i] !== ")") {
            throw new Error("Unterminated list of notations");
          }
          i++;
          attributeType += " (" + allowedNotations.join("|") + ")";
        } else {
          while (i < xmlData.length && !/\s/.test(xmlData[i])) {
            attributeType += xmlData[i];
            i++;
          }
          const validTypes = ["CDATA", "ID", "IDREF", "IDREFS", "ENTITY", "ENTITIES", "NMTOKEN", "NMTOKENS"];
          if (!this.suppressValidationErr && !validTypes.includes(attributeType.toUpperCase())) {
            throw new Error(`Invalid attribute type: "${attributeType}"`);
          }
        }
        i = skipWhitespace(xmlData, i);
        let defaultValue = "";
        if (xmlData.substring(i, i + 8).toUpperCase() === "#REQUIRED") {
          defaultValue = "#REQUIRED";
          i += 8;
        } else if (xmlData.substring(i, i + 7).toUpperCase() === "#IMPLIED") {
          defaultValue = "#IMPLIED";
          i += 7;
        } else {
          [i, defaultValue] = this.readIdentifierVal(xmlData, i, "ATTLIST");
        }
        return {
          elementName,
          attributeName,
          attributeType,
          defaultValue,
          index: i
        };
      }
    };
    var skipWhitespace = (data, index) => {
      while (index < data.length && /\s/.test(data[index])) {
        index++;
      }
      return index;
    };
    function hasSeq(data, seq, i) {
      for (let j = 0; j < seq.length; j++) {
        if (seq[j] !== data[i + j + 1]) return false;
      }
      return true;
    }
    function validateEntityName(name) {
      if (util.isName(name))
        return name;
      else
        throw new Error(`Invalid entity name ${name}`);
    }
    module2.exports = DocTypeReader;
  }
});

// node_modules/strnum/strnum.js
var require_strnum = __commonJS({
  "node_modules/strnum/strnum.js"(exports2, module2) {
    var hexRegex = /^[-+]?0x[a-fA-F0-9]+$/;
    var numRegex = /^([\-\+])?(0*)([0-9]*(\.[0-9]*)?)$/;
    var consider = {
      hex: true,
      // oct: false,
      leadingZeros: true,
      decimalPoint: ".",
      eNotation: true
      //skipLike: /regex/
    };
    function toNumber(str, options = {}) {
      options = Object.assign({}, consider, options);
      if (!str || typeof str !== "string") return str;
      let trimmedStr = str.trim();
      if (options.skipLike !== void 0 && options.skipLike.test(trimmedStr)) return str;
      else if (str === "0") return 0;
      else if (options.hex && hexRegex.test(trimmedStr)) {
        return parse_int(trimmedStr, 16);
      } else if (trimmedStr.search(/[eE]/) !== -1) {
        const notation = trimmedStr.match(/^([-\+])?(0*)([0-9]*(\.[0-9]*)?[eE][-\+]?[0-9]+)$/);
        if (notation) {
          if (options.leadingZeros) {
            trimmedStr = (notation[1] || "") + notation[3];
          } else {
            if (notation[2] === "0" && notation[3][0] === ".") {
            } else {
              return str;
            }
          }
          return options.eNotation ? Number(trimmedStr) : str;
        } else {
          return str;
        }
      } else {
        const match = numRegex.exec(trimmedStr);
        if (match) {
          const sign = match[1];
          const leadingZeros = match[2];
          let numTrimmedByZeros = trimZeros(match[3]);
          if (!options.leadingZeros && leadingZeros.length > 0 && sign && trimmedStr[2] !== ".") return str;
          else if (!options.leadingZeros && leadingZeros.length > 0 && !sign && trimmedStr[1] !== ".") return str;
          else if (options.leadingZeros && leadingZeros === str) return 0;
          else {
            const num = Number(trimmedStr);
            const numStr = "" + num;
            if (numStr.search(/[eE]/) !== -1) {
              if (options.eNotation) return num;
              else return str;
            } else if (trimmedStr.indexOf(".") !== -1) {
              if (numStr === "0" && numTrimmedByZeros === "") return num;
              else if (numStr === numTrimmedByZeros) return num;
              else if (sign && numStr === "-" + numTrimmedByZeros) return num;
              else return str;
            }
            if (leadingZeros) {
              return numTrimmedByZeros === numStr || sign + numTrimmedByZeros === numStr ? num : str;
            } else {
              return trimmedStr === numStr || trimmedStr === sign + numStr ? num : str;
            }
          }
        } else {
          return str;
        }
      }
    }
    function trimZeros(numStr) {
      if (numStr && numStr.indexOf(".") !== -1) {
        numStr = numStr.replace(/0+$/, "");
        if (numStr === ".") numStr = "0";
        else if (numStr[0] === ".") numStr = "0" + numStr;
        else if (numStr[numStr.length - 1] === ".") numStr = numStr.substr(0, numStr.length - 1);
        return numStr;
      }
      return numStr;
    }
    function parse_int(numStr, base) {
      if (parseInt) return parseInt(numStr, base);
      else if (Number.parseInt) return Number.parseInt(numStr, base);
      else if (window && window.parseInt) return window.parseInt(numStr, base);
      else throw new Error("parseInt, Number.parseInt, window.parseInt are not supported");
    }
    module2.exports = toNumber;
  }
});

// node_modules/fast-xml-parser/src/ignoreAttributes.js
var require_ignoreAttributes = __commonJS({
  "node_modules/fast-xml-parser/src/ignoreAttributes.js"(exports2, module2) {
    function getIgnoreAttributesFn(ignoreAttributes) {
      if (typeof ignoreAttributes === "function") {
        return ignoreAttributes;
      }
      if (Array.isArray(ignoreAttributes)) {
        return (attrName) => {
          for (const pattern of ignoreAttributes) {
            if (typeof pattern === "string" && attrName === pattern) {
              return true;
            }
            if (pattern instanceof RegExp && pattern.test(attrName)) {
              return true;
            }
          }
        };
      }
      return () => false;
    }
    module2.exports = getIgnoreAttributesFn;
  }
});

// node_modules/fast-xml-parser/src/xmlparser/OrderedObjParser.js
var require_OrderedObjParser = __commonJS({
  "node_modules/fast-xml-parser/src/xmlparser/OrderedObjParser.js"(exports2, module2) {
    "use strict";
    var util = require_util();
    var xmlNode = require_xmlNode();
    var DocTypeReader = require_DocTypeReader();
    var toNumber = require_strnum();
    var getIgnoreAttributesFn = require_ignoreAttributes();
    var OrderedObjParser = class {
      constructor(options) {
        this.options = options;
        this.currentNode = null;
        this.tagsNodeStack = [];
        this.docTypeEntities = {};
        this.lastEntities = {
          "apos": { regex: /&(apos|#39|#x27);/g, val: "'" },
          "gt": { regex: /&(gt|#62|#x3E);/g, val: ">" },
          "lt": { regex: /&(lt|#60|#x3C);/g, val: "<" },
          "quot": { regex: /&(quot|#34|#x22);/g, val: '"' }
        };
        this.ampEntity = { regex: /&(amp|#38|#x26);/g, val: "&" };
        this.htmlEntities = {
          "space": { regex: /&(nbsp|#160);/g, val: " " },
          // "lt" : { regex: /&(lt|#60);/g, val: "<" },
          // "gt" : { regex: /&(gt|#62);/g, val: ">" },
          // "amp" : { regex: /&(amp|#38);/g, val: "&" },
          // "quot" : { regex: /&(quot|#34);/g, val: "\"" },
          // "apos" : { regex: /&(apos|#39);/g, val: "'" },
          "cent": { regex: /&(cent|#162);/g, val: "\xA2" },
          "pound": { regex: /&(pound|#163);/g, val: "\xA3" },
          "yen": { regex: /&(yen|#165);/g, val: "\xA5" },
          "euro": { regex: /&(euro|#8364);/g, val: "\u20AC" },
          "copyright": { regex: /&(copy|#169);/g, val: "\xA9" },
          "reg": { regex: /&(reg|#174);/g, val: "\xAE" },
          "inr": { regex: /&(inr|#8377);/g, val: "\u20B9" },
          "num_dec": { regex: /&#([0-9]{1,7});/g, val: (_, str) => fromCodePoint(str, 10, "&#") },
          "num_hex": { regex: /&#x([0-9a-fA-F]{1,6});/g, val: (_, str) => fromCodePoint(str, 16, "&#x") }
        };
        this.addExternalEntities = addExternalEntities;
        this.parseXml = parseXml;
        this.parseTextData = parseTextData;
        this.resolveNameSpace = resolveNameSpace;
        this.buildAttributesMap = buildAttributesMap;
        this.isItStopNode = isItStopNode;
        this.replaceEntitiesValue = replaceEntitiesValue;
        this.readStopNodeData = readStopNodeData;
        this.saveTextToParentTag = saveTextToParentTag;
        this.addChild = addChild;
        this.ignoreAttributesFn = getIgnoreAttributesFn(this.options.ignoreAttributes);
        this.entityExpansionCount = 0;
        this.currentExpandedLength = 0;
        if (this.options.stopNodes && this.options.stopNodes.length > 0) {
          this.stopNodesExact = /* @__PURE__ */ new Set();
          this.stopNodesWildcard = /* @__PURE__ */ new Set();
          for (let i = 0; i < this.options.stopNodes.length; i++) {
            const stopNodeExp = this.options.stopNodes[i];
            if (typeof stopNodeExp !== "string") continue;
            if (stopNodeExp.startsWith("*.")) {
              this.stopNodesWildcard.add(stopNodeExp.substring(2));
            } else {
              this.stopNodesExact.add(stopNodeExp);
            }
          }
        }
      }
    };
    function addExternalEntities(externalEntities) {
      const entKeys = Object.keys(externalEntities);
      for (let i = 0; i < entKeys.length; i++) {
        const ent = entKeys[i];
        const escaped = ent.replace(/[.\-+*:]/g, "\\.");
        this.lastEntities[ent] = {
          regex: new RegExp("&" + escaped + ";", "g"),
          val: externalEntities[ent]
        };
      }
    }
    function parseTextData(val, tagName, jPath, dontTrim, hasAttributes, isLeafNode, escapeEntities) {
      if (val !== void 0) {
        if (this.options.trimValues && !dontTrim) {
          val = val.trim();
        }
        if (val.length > 0) {
          if (!escapeEntities) val = this.replaceEntitiesValue(val, tagName, jPath);
          const newval = this.options.tagValueProcessor(tagName, val, jPath, hasAttributes, isLeafNode);
          if (newval === null || newval === void 0) {
            return val;
          } else if (typeof newval !== typeof val || newval !== val) {
            return newval;
          } else if (this.options.trimValues) {
            return parseValue(val, this.options.parseTagValue, this.options.numberParseOptions);
          } else {
            const trimmedVal = val.trim();
            if (trimmedVal === val) {
              return parseValue(val, this.options.parseTagValue, this.options.numberParseOptions);
            } else {
              return val;
            }
          }
        }
      }
    }
    function resolveNameSpace(tagname) {
      if (this.options.removeNSPrefix) {
        const tags = tagname.split(":");
        const prefix = tagname.charAt(0) === "/" ? "/" : "";
        if (tags[0] === "xmlns") {
          return "";
        }
        if (tags.length === 2) {
          tagname = prefix + tags[1];
        }
      }
      return tagname;
    }
    var attrsRegx = new RegExp(`([^\\s=]+)\\s*(=\\s*(['"])([\\s\\S]*?)\\3)?`, "gm");
    function buildAttributesMap(attrStr, jPath, tagName) {
      if (this.options.ignoreAttributes !== true && typeof attrStr === "string") {
        const matches = util.getAllMatches(attrStr, attrsRegx);
        const len = matches.length;
        const attrs = {};
        for (let i = 0; i < len; i++) {
          const attrName = this.resolveNameSpace(matches[i][1]);
          if (this.ignoreAttributesFn(attrName, jPath)) {
            continue;
          }
          let oldVal = matches[i][4];
          let aName = this.options.attributeNamePrefix + attrName;
          if (attrName.length) {
            if (this.options.transformAttributeName) {
              aName = this.options.transformAttributeName(aName);
            }
            aName = sanitizeName(aName, this.options);
            if (oldVal !== void 0) {
              if (this.options.trimValues) {
                oldVal = oldVal.trim();
              }
              oldVal = this.replaceEntitiesValue(oldVal, tagName, jPath);
              const newVal = this.options.attributeValueProcessor(attrName, oldVal, jPath);
              if (newVal === null || newVal === void 0) {
                attrs[aName] = oldVal;
              } else if (typeof newVal !== typeof oldVal || newVal !== oldVal) {
                attrs[aName] = newVal;
              } else {
                attrs[aName] = parseValue(
                  oldVal,
                  this.options.parseAttributeValue,
                  this.options.numberParseOptions
                );
              }
            } else if (this.options.allowBooleanAttributes) {
              attrs[aName] = true;
            }
          }
        }
        if (!Object.keys(attrs).length) {
          return;
        }
        if (this.options.attributesGroupName) {
          const attrCollection = {};
          attrCollection[this.options.attributesGroupName] = attrs;
          return attrCollection;
        }
        return attrs;
      }
    }
    var parseXml = function(xmlData) {
      xmlData = xmlData.replace(/\r\n?/g, "\n");
      const xmlObj = new xmlNode("!xml");
      let currentNode = xmlObj;
      let textData = "";
      let jPath = "";
      this.entityExpansionCount = 0;
      this.currentExpandedLength = 0;
      const docTypeReader = new DocTypeReader(this.options.processEntities);
      for (let i = 0; i < xmlData.length; i++) {
        const ch = xmlData[i];
        if (ch === "<") {
          if (xmlData[i + 1] === "/") {
            const closeIndex = findClosingIndex(xmlData, ">", i, "Closing Tag is not closed.");
            let tagName = xmlData.substring(i + 2, closeIndex).trim();
            if (this.options.removeNSPrefix) {
              const colonIndex = tagName.indexOf(":");
              if (colonIndex !== -1) {
                tagName = tagName.substr(colonIndex + 1);
              }
            }
            if (this.options.transformTagName) {
              tagName = this.options.transformTagName(tagName);
            }
            if (currentNode) {
              textData = this.saveTextToParentTag(textData, currentNode, jPath);
            }
            const lastTagName = jPath.substring(jPath.lastIndexOf(".") + 1);
            if (tagName && this.options.unpairedTags.indexOf(tagName) !== -1) {
              throw new Error(`Unpaired tag can not be used as closing tag: </${tagName}>`);
            }
            let propIndex = 0;
            if (lastTagName && this.options.unpairedTags.indexOf(lastTagName) !== -1) {
              propIndex = jPath.lastIndexOf(".", jPath.lastIndexOf(".") - 1);
              this.tagsNodeStack.pop();
            } else {
              propIndex = jPath.lastIndexOf(".");
            }
            jPath = jPath.substring(0, propIndex);
            currentNode = this.tagsNodeStack.pop();
            textData = "";
            i = closeIndex;
          } else if (xmlData[i + 1] === "?") {
            let tagData = readTagExp(xmlData, i, false, "?>");
            if (!tagData) throw new Error("Pi Tag is not closed.");
            textData = this.saveTextToParentTag(textData, currentNode, jPath);
            if (this.options.ignoreDeclaration && tagData.tagName === "?xml" || this.options.ignorePiTags) {
            } else {
              const childNode = new xmlNode(tagData.tagName);
              childNode.add(this.options.textNodeName, "");
              if (tagData.tagName !== tagData.tagExp && tagData.attrExpPresent) {
                childNode[":@"] = this.buildAttributesMap(tagData.tagExp, jPath, tagData.tagName);
              }
              this.addChild(currentNode, childNode, jPath, i);
            }
            i = tagData.closeIndex + 1;
          } else if (xmlData.substr(i + 1, 3) === "!--") {
            const endIndex = findClosingIndex(xmlData, "-->", i + 4, "Comment is not closed.");
            if (this.options.commentPropName) {
              const comment = xmlData.substring(i + 4, endIndex - 2);
              textData = this.saveTextToParentTag(textData, currentNode, jPath);
              currentNode.add(this.options.commentPropName, [{ [this.options.textNodeName]: comment }]);
            }
            i = endIndex;
          } else if (xmlData.substr(i + 1, 2) === "!D") {
            const result = docTypeReader.readDocType(xmlData, i);
            this.docTypeEntities = result.entities;
            i = result.i;
          } else if (xmlData.substr(i + 1, 2) === "![") {
            const closeIndex = findClosingIndex(xmlData, "]]>", i, "CDATA is not closed.") - 2;
            const tagExp = xmlData.substring(i + 9, closeIndex);
            textData = this.saveTextToParentTag(textData, currentNode, jPath);
            let val = this.parseTextData(tagExp, currentNode.tagname, jPath, true, false, true, true);
            if (val == void 0) val = "";
            if (this.options.cdataPropName) {
              currentNode.add(this.options.cdataPropName, [{ [this.options.textNodeName]: tagExp }]);
            } else {
              currentNode.add(this.options.textNodeName, val);
            }
            i = closeIndex + 2;
          } else {
            let result = readTagExp(xmlData, i, this.options.removeNSPrefix);
            let tagName = result.tagName;
            const rawTagName = result.rawTagName;
            let tagExp = result.tagExp;
            let attrExpPresent = result.attrExpPresent;
            let closeIndex = result.closeIndex;
            if (this.options.transformTagName) {
              const newTagName = this.options.transformTagName(tagName);
              if (tagExp === tagName) {
                tagExp = newTagName;
              }
              tagName = newTagName;
            }
            if (this.options.strictReservedNames && (tagName === this.options.commentPropName || tagName === this.options.cdataPropName || tagName === this.options.textNodeName || tagName === this.options.attributesGroupName)) {
              throw new Error(`Invalid tag name: ${tagName}`);
            }
            if (currentNode && textData) {
              if (currentNode.tagname !== "!xml") {
                textData = this.saveTextToParentTag(textData, currentNode, jPath, false);
              }
            }
            const lastTag = currentNode;
            if (lastTag && this.options.unpairedTags.indexOf(lastTag.tagname) !== -1) {
              currentNode = this.tagsNodeStack.pop();
              jPath = jPath.substring(0, jPath.lastIndexOf("."));
            }
            if (tagName !== xmlObj.tagname) {
              jPath += jPath ? "." + tagName : tagName;
            }
            const startIndex = i;
            if (this.isItStopNode(this.stopNodesExact, this.stopNodesWildcard, jPath, tagName)) {
              let tagContent = "";
              if (tagExp.length > 0 && tagExp.lastIndexOf("/") === tagExp.length - 1) {
                if (tagName[tagName.length - 1] === "/") {
                  tagName = tagName.substr(0, tagName.length - 1);
                  jPath = jPath.substr(0, jPath.length - 1);
                  tagExp = tagName;
                } else {
                  tagExp = tagExp.substr(0, tagExp.length - 1);
                }
                i = result.closeIndex;
              } else if (this.options.unpairedTags.indexOf(tagName) !== -1) {
                i = result.closeIndex;
              } else {
                const result2 = this.readStopNodeData(xmlData, rawTagName, closeIndex + 1);
                if (!result2) throw new Error(`Unexpected end of ${rawTagName}`);
                i = result2.i;
                tagContent = result2.tagContent;
              }
              const childNode = new xmlNode(tagName);
              if (tagName !== tagExp && attrExpPresent) {
                childNode[":@"] = this.buildAttributesMap(tagExp, jPath, tagName);
              }
              if (tagContent) {
                tagContent = this.parseTextData(tagContent, tagName, jPath, true, attrExpPresent, true, true);
              }
              jPath = jPath.substr(0, jPath.lastIndexOf("."));
              childNode.add(this.options.textNodeName, tagContent);
              this.addChild(currentNode, childNode, jPath, startIndex);
            } else {
              if (tagExp.length > 0 && tagExp.lastIndexOf("/") === tagExp.length - 1) {
                if (tagName[tagName.length - 1] === "/") {
                  tagName = tagName.substr(0, tagName.length - 1);
                  jPath = jPath.substr(0, jPath.length - 1);
                  tagExp = tagName;
                } else {
                  tagExp = tagExp.substr(0, tagExp.length - 1);
                }
                if (this.options.transformTagName) {
                  const newTagName = this.options.transformTagName(tagName);
                  if (tagExp === tagName) {
                    tagExp = newTagName;
                  }
                  tagName = newTagName;
                }
                const childNode = new xmlNode(tagName);
                if (tagName !== tagExp && attrExpPresent) {
                  childNode[":@"] = this.buildAttributesMap(tagExp, jPath, tagName);
                }
                this.addChild(currentNode, childNode, jPath, startIndex);
                jPath = jPath.substr(0, jPath.lastIndexOf("."));
              } else if (this.options.unpairedTags.indexOf(tagName) !== -1) {
                const childNode = new xmlNode(tagName);
                if (tagName !== tagExp && attrExpPresent) {
                  childNode[":@"] = this.buildAttributesMap(tagExp, jPath);
                }
                this.addChild(currentNode, childNode, jPath, startIndex);
                jPath = jPath.substr(0, jPath.lastIndexOf("."));
                i = result.closeIndex;
                continue;
              } else {
                const childNode = new xmlNode(tagName);
                if (this.tagsNodeStack.length > this.options.maxNestedTags) {
                  throw new Error("Maximum nested tags exceeded");
                }
                this.tagsNodeStack.push(currentNode);
                if (tagName !== tagExp && attrExpPresent) {
                  childNode[":@"] = this.buildAttributesMap(tagExp, jPath, tagName);
                }
                this.addChild(currentNode, childNode, jPath);
                currentNode = childNode;
              }
              textData = "";
              i = closeIndex;
            }
          }
        } else {
          textData += xmlData[i];
        }
      }
      return xmlObj.child;
    };
    function addChild(currentNode, childNode, jPath, startIndex) {
      if (!this.options.captureMetaData) startIndex = void 0;
      const result = this.options.updateTag(childNode.tagname, jPath, childNode[":@"]);
      if (result === false) {
      } else if (typeof result === "string") {
        childNode.tagname = result;
        currentNode.addChild(childNode, startIndex);
      } else {
        currentNode.addChild(childNode, startIndex);
      }
    }
    var replaceEntitiesValue = function(val, tagName, jPath) {
      if (val.indexOf("&") === -1) {
        return val;
      }
      const entityConfig = this.options.processEntities;
      if (!entityConfig.enabled) {
        return val;
      }
      if (entityConfig.allowedTags) {
        if (!entityConfig.allowedTags.includes(tagName)) {
          return val;
        }
      }
      if (entityConfig.tagFilter) {
        if (!entityConfig.tagFilter(tagName, jPath)) {
          return val;
        }
      }
      for (let entityName in this.docTypeEntities) {
        const entity = this.docTypeEntities[entityName];
        const matches = val.match(entity.regx);
        if (matches) {
          this.entityExpansionCount += matches.length;
          if (entityConfig.maxTotalExpansions && this.entityExpansionCount > entityConfig.maxTotalExpansions) {
            throw new Error(
              `Entity expansion limit exceeded: ${this.entityExpansionCount} > ${entityConfig.maxTotalExpansions}`
            );
          }
          const lengthBefore = val.length;
          val = val.replace(entity.regx, entity.val);
          if (entityConfig.maxExpandedLength) {
            this.currentExpandedLength += val.length - lengthBefore;
            if (this.currentExpandedLength > entityConfig.maxExpandedLength) {
              throw new Error(
                `Total expanded content size exceeded: ${this.currentExpandedLength} > ${entityConfig.maxExpandedLength}`
              );
            }
          }
        }
      }
      if (val.indexOf("&") === -1) return val;
      for (const entityName of Object.keys(this.lastEntities)) {
        const entity = this.lastEntities[entityName];
        const matches = val.match(entity.regex);
        if (matches) {
          this.entityExpansionCount += matches.length;
          if (entityConfig.maxTotalExpansions && this.entityExpansionCount > entityConfig.maxTotalExpansions) {
            throw new Error(
              `Entity expansion limit exceeded: ${this.entityExpansionCount} > ${entityConfig.maxTotalExpansions}`
            );
          }
        }
        val = val.replace(entity.regex, entity.val);
      }
      if (val.indexOf("&") === -1) return val;
      if (this.options.htmlEntities) {
        for (const entityName of Object.keys(this.htmlEntities)) {
          const entity = this.htmlEntities[entityName];
          const matches = val.match(entity.regex);
          if (matches) {
            this.entityExpansionCount += matches.length;
            if (entityConfig.maxTotalExpansions && this.entityExpansionCount > entityConfig.maxTotalExpansions) {
              throw new Error(
                `Entity expansion limit exceeded: ${this.entityExpansionCount} > ${entityConfig.maxTotalExpansions}`
              );
            }
          }
          val = val.replace(entity.regex, entity.val);
        }
      }
      val = val.replace(this.ampEntity.regex, this.ampEntity.val);
      return val;
    };
    function saveTextToParentTag(textData, parentNode, jPath, isLeafNode) {
      if (textData) {
        if (isLeafNode === void 0) isLeafNode = parentNode.child.length === 0;
        textData = this.parseTextData(
          textData,
          parentNode.tagname,
          jPath,
          false,
          parentNode[":@"] ? Object.keys(parentNode[":@"]).length !== 0 : false,
          isLeafNode
        );
        if (textData !== void 0 && textData !== "")
          parentNode.add(this.options.textNodeName, textData);
        textData = "";
      }
      return textData;
    }
    function isItStopNode(stopNodesExact, stopNodesWildcard, jPath, currentTagName) {
      if (stopNodesWildcard && stopNodesWildcard.has(currentTagName)) return true;
      if (stopNodesExact && stopNodesExact.has(jPath)) return true;
      return false;
    }
    function tagExpWithClosingIndex(xmlData, i, closingChar = ">") {
      let attrBoundary;
      let tagExp = "";
      for (let index = i; index < xmlData.length; index++) {
        let ch = xmlData[index];
        if (attrBoundary) {
          if (ch === attrBoundary) attrBoundary = "";
        } else if (ch === '"' || ch === "'") {
          attrBoundary = ch;
        } else if (ch === closingChar[0]) {
          if (closingChar[1]) {
            if (xmlData[index + 1] === closingChar[1]) {
              return {
                data: tagExp,
                index
              };
            }
          } else {
            return {
              data: tagExp,
              index
            };
          }
        } else if (ch === "	") {
          ch = " ";
        }
        tagExp += ch;
      }
    }
    function findClosingIndex(xmlData, str, i, errMsg) {
      const closingIndex = xmlData.indexOf(str, i);
      if (closingIndex === -1) {
        throw new Error(errMsg);
      } else {
        return closingIndex + str.length - 1;
      }
    }
    function readTagExp(xmlData, i, removeNSPrefix, closingChar = ">") {
      const result = tagExpWithClosingIndex(xmlData, i + 1, closingChar);
      if (!result) return;
      let tagExp = result.data;
      const closeIndex = result.index;
      const separatorIndex = tagExp.search(/\s/);
      let tagName = tagExp;
      let attrExpPresent = true;
      if (separatorIndex !== -1) {
        tagName = tagExp.substring(0, separatorIndex);
        tagExp = tagExp.substring(separatorIndex + 1).trimStart();
      }
      const rawTagName = tagName;
      if (removeNSPrefix) {
        const colonIndex = tagName.indexOf(":");
        if (colonIndex !== -1) {
          tagName = tagName.substr(colonIndex + 1);
          attrExpPresent = tagName !== result.data.substr(colonIndex + 1);
        }
      }
      return {
        tagName,
        tagExp,
        closeIndex,
        attrExpPresent,
        rawTagName
      };
    }
    function readStopNodeData(xmlData, tagName, i) {
      const startIndex = i;
      let openTagCount = 1;
      for (; i < xmlData.length; i++) {
        if (xmlData[i] === "<") {
          if (xmlData[i + 1] === "/") {
            const closeIndex = findClosingIndex(xmlData, ">", i, `${tagName} is not closed`);
            let closeTagName = xmlData.substring(i + 2, closeIndex).trim();
            if (closeTagName === tagName) {
              openTagCount--;
              if (openTagCount === 0) {
                return {
                  tagContent: xmlData.substring(startIndex, i),
                  i: closeIndex
                };
              }
            }
            i = closeIndex;
          } else if (xmlData[i + 1] === "?") {
            const closeIndex = findClosingIndex(xmlData, "?>", i + 1, "StopNode is not closed.");
            i = closeIndex;
          } else if (xmlData.substr(i + 1, 3) === "!--") {
            const closeIndex = findClosingIndex(xmlData, "-->", i + 3, "StopNode is not closed.");
            i = closeIndex;
          } else if (xmlData.substr(i + 1, 2) === "![") {
            const closeIndex = findClosingIndex(xmlData, "]]>", i, "StopNode is not closed.") - 2;
            i = closeIndex;
          } else {
            const tagData = readTagExp(xmlData, i, ">");
            if (tagData) {
              const openTagName = tagData && tagData.tagName;
              if (openTagName === tagName && tagData.tagExp[tagData.tagExp.length - 1] !== "/") {
                openTagCount++;
              }
              i = tagData.closeIndex;
            }
          }
        }
      }
    }
    function parseValue(val, shouldParse, options) {
      if (shouldParse && typeof val === "string") {
        const newval = val.trim();
        if (newval === "true") return true;
        else if (newval === "false") return false;
        else return toNumber(val, options);
      } else {
        if (util.isExist(val)) {
          return val;
        } else {
          return "";
        }
      }
    }
    function fromCodePoint(str, base, prefix) {
      const codePoint = Number.parseInt(str, base);
      if (codePoint >= 0 && codePoint <= 1114111) {
        return String.fromCodePoint(codePoint);
      } else {
        return prefix + str + ";";
      }
    }
    function sanitizeName(name, options) {
      if (util.criticalProperties.includes(name)) {
        throw new Error(`[SECURITY] Invalid name: "${name}" is a reserved JavaScript keyword that could cause prototype pollution`);
      } else if (util.DANGEROUS_PROPERTY_NAMES.includes(name)) {
        return options.onDangerousProperty(name);
      }
      return name;
    }
    module2.exports = OrderedObjParser;
  }
});

// node_modules/fast-xml-parser/src/xmlparser/node2json.js
var require_node2json = __commonJS({
  "node_modules/fast-xml-parser/src/xmlparser/node2json.js"(exports2) {
    "use strict";
    function prettify(node, options) {
      return compress(node, options);
    }
    function compress(arr, options, jPath) {
      let text;
      const compressedObj = {};
      for (let i = 0; i < arr.length; i++) {
        const tagObj = arr[i];
        const property = propName(tagObj);
        let newJpath = "";
        if (jPath === void 0) newJpath = property;
        else newJpath = jPath + "." + property;
        if (property === options.textNodeName) {
          if (text === void 0) text = tagObj[property];
          else text += "" + tagObj[property];
        } else if (property === void 0) {
          continue;
        } else if (tagObj[property]) {
          let val = compress(tagObj[property], options, newJpath);
          const isLeaf = isLeafTag(val, options);
          if (tagObj[":@"]) {
            assignAttributes(val, tagObj[":@"], newJpath, options);
          } else if (Object.keys(val).length === 1 && val[options.textNodeName] !== void 0 && !options.alwaysCreateTextNode) {
            val = val[options.textNodeName];
          } else if (Object.keys(val).length === 0) {
            if (options.alwaysCreateTextNode) val[options.textNodeName] = "";
            else val = "";
          }
          if (compressedObj[property] !== void 0 && compressedObj.hasOwnProperty(property)) {
            if (!Array.isArray(compressedObj[property])) {
              compressedObj[property] = [compressedObj[property]];
            }
            compressedObj[property].push(val);
          } else {
            if (options.isArray(property, newJpath, isLeaf)) {
              compressedObj[property] = [val];
            } else {
              compressedObj[property] = val;
            }
          }
        }
      }
      if (typeof text === "string") {
        if (text.length > 0) compressedObj[options.textNodeName] = text;
      } else if (text !== void 0) compressedObj[options.textNodeName] = text;
      return compressedObj;
    }
    function propName(obj) {
      const keys = Object.keys(obj);
      for (let i = 0; i < keys.length; i++) {
        const key = keys[i];
        if (key !== ":@") return key;
      }
    }
    function assignAttributes(obj, attrMap, jpath, options) {
      if (attrMap) {
        const keys = Object.keys(attrMap);
        const len = keys.length;
        for (let i = 0; i < len; i++) {
          const atrrName = keys[i];
          if (options.isArray(atrrName, jpath + "." + atrrName, true, true)) {
            obj[atrrName] = [attrMap[atrrName]];
          } else {
            obj[atrrName] = attrMap[atrrName];
          }
        }
      }
    }
    function isLeafTag(obj, options) {
      const { textNodeName } = options;
      const propCount = Object.keys(obj).length;
      if (propCount === 0) {
        return true;
      }
      if (propCount === 1 && (obj[textNodeName] || typeof obj[textNodeName] === "boolean" || obj[textNodeName] === 0)) {
        return true;
      }
      return false;
    }
    exports2.prettify = prettify;
  }
});

// node_modules/fast-xml-parser/src/xmlparser/XMLParser.js
var require_XMLParser = __commonJS({
  "node_modules/fast-xml-parser/src/xmlparser/XMLParser.js"(exports2, module2) {
    var { buildOptions } = require_OptionsBuilder();
    var OrderedObjParser = require_OrderedObjParser();
    var { prettify } = require_node2json();
    var validator = require_validator();
    var XMLParser2 = class {
      constructor(options) {
        this.externalEntities = {};
        this.options = buildOptions(options);
      }
      /**
       * Parse XML dats to JS object 
       * @param {string|Buffer} xmlData 
       * @param {boolean|Object} validationOption 
       */
      parse(xmlData, validationOption) {
        if (typeof xmlData === "string") {
        } else if (xmlData.toString) {
          xmlData = xmlData.toString();
        } else {
          throw new Error("XML data is accepted in String or Bytes[] form.");
        }
        if (validationOption) {
          if (validationOption === true) validationOption = {};
          const result = validator.validate(xmlData, validationOption);
          if (result !== true) {
            throw Error(`${result.err.msg}:${result.err.line}:${result.err.col}`);
          }
        }
        const orderedObjParser = new OrderedObjParser(this.options);
        orderedObjParser.addExternalEntities(this.externalEntities);
        const orderedResult = orderedObjParser.parseXml(xmlData);
        if (this.options.preserveOrder || orderedResult === void 0) return orderedResult;
        else return prettify(orderedResult, this.options);
      }
      /**
       * Add Entity which is not by default supported by this library
       * @param {string} key 
       * @param {string} value 
       */
      addEntity(key, value) {
        if (value.indexOf("&") !== -1) {
          throw new Error("Entity value can't have '&'");
        } else if (key.indexOf("&") !== -1 || key.indexOf(";") !== -1) {
          throw new Error("An entity must be set without '&' and ';'. Eg. use '#xD' for '&#xD;'");
        } else if (value === "&") {
          throw new Error("An entity with value '&' is not permitted");
        } else {
          this.externalEntities[key] = value;
        }
      }
    };
    module2.exports = XMLParser2;
  }
});

// node_modules/fast-xml-parser/src/xmlbuilder/orderedJs2Xml.js
var require_orderedJs2Xml = __commonJS({
  "node_modules/fast-xml-parser/src/xmlbuilder/orderedJs2Xml.js"(exports2, module2) {
    var EOL = "\n";
    function toXml(jArray, options) {
      let indentation = "";
      if (options.format && options.indentBy.length > 0) {
        indentation = EOL;
      }
      return arrToStr(jArray, options, "", indentation);
    }
    function arrToStr(arr, options, jPath, indentation) {
      let xmlStr = "";
      let isPreviousElementTag = false;
      if (!Array.isArray(arr)) {
        if (arr !== void 0 && arr !== null) {
          let text = arr.toString();
          text = replaceEntitiesValue(text, options);
          return text;
        }
        return "";
      }
      for (let i = 0; i < arr.length; i++) {
        const tagObj = arr[i];
        const tagName = propName(tagObj);
        if (tagName === void 0) continue;
        let newJPath = "";
        if (jPath.length === 0) newJPath = tagName;
        else newJPath = `${jPath}.${tagName}`;
        if (tagName === options.textNodeName) {
          let tagText = tagObj[tagName];
          if (!isStopNode(newJPath, options)) {
            tagText = options.tagValueProcessor(tagName, tagText);
            tagText = replaceEntitiesValue(tagText, options);
          }
          if (isPreviousElementTag) {
            xmlStr += indentation;
          }
          xmlStr += tagText;
          isPreviousElementTag = false;
          continue;
        } else if (tagName === options.cdataPropName) {
          if (isPreviousElementTag) {
            xmlStr += indentation;
          }
          const cdataVal = String(tagObj[tagName][0][options.textNodeName]).replace(/\]\]>/g, "]]]]><![CDATA[>");
          xmlStr += `<![CDATA[${cdataVal}]]>`;
          isPreviousElementTag = false;
          continue;
        } else if (tagName === options.commentPropName) {
          const commentVal = String(tagObj[tagName][0][options.textNodeName]).replace(/--/g, "- -").replace(/-$/, "- ");
          xmlStr += indentation + `<!--${commentVal}-->`;
          isPreviousElementTag = true;
          continue;
        } else if (tagName[0] === "?") {
          const attStr2 = attr_to_str(tagObj[":@"], options);
          const tempInd = tagName === "?xml" ? "" : indentation;
          let piTextNodeName = tagObj[tagName][0][options.textNodeName];
          piTextNodeName = piTextNodeName.length !== 0 ? " " + piTextNodeName : "";
          xmlStr += tempInd + `<${tagName}${piTextNodeName}${attStr2}?>`;
          isPreviousElementTag = true;
          continue;
        }
        let newIdentation = indentation;
        if (newIdentation !== "") {
          newIdentation += options.indentBy;
        }
        const attStr = attr_to_str(tagObj[":@"], options);
        const tagStart = indentation + `<${tagName}${attStr}`;
        const tagValue = arrToStr(tagObj[tagName], options, newJPath, newIdentation);
        if (options.unpairedTags.indexOf(tagName) !== -1) {
          if (options.suppressUnpairedNode) xmlStr += tagStart + ">";
          else xmlStr += tagStart + "/>";
        } else if ((!tagValue || tagValue.length === 0) && options.suppressEmptyNode) {
          xmlStr += tagStart + "/>";
        } else if (tagValue && tagValue.endsWith(">")) {
          xmlStr += tagStart + `>${tagValue}${indentation}</${tagName}>`;
        } else {
          xmlStr += tagStart + ">";
          if (tagValue && indentation !== "" && (tagValue.includes("/>") || tagValue.includes("</"))) {
            xmlStr += indentation + options.indentBy + tagValue + indentation;
          } else {
            xmlStr += tagValue;
          }
          xmlStr += `</${tagName}>`;
        }
        isPreviousElementTag = true;
      }
      return xmlStr;
    }
    function propName(obj) {
      const keys = Object.keys(obj);
      for (let i = 0; i < keys.length; i++) {
        const key = keys[i];
        if (!Object.prototype.hasOwnProperty.call(obj, key)) continue;
        if (key !== ":@") return key;
      }
    }
    function attr_to_str(attrMap, options) {
      let attrStr = "";
      if (attrMap && !options.ignoreAttributes) {
        for (let attr in attrMap) {
          if (!Object.prototype.hasOwnProperty.call(attrMap, attr)) continue;
          let attrVal = options.attributeValueProcessor(attr, attrMap[attr]);
          attrVal = replaceEntitiesValue(attrVal, options);
          if (attrVal === true && options.suppressBooleanAttributes) {
            attrStr += ` ${attr.substr(options.attributeNamePrefix.length)}`;
          } else {
            attrStr += ` ${attr.substr(options.attributeNamePrefix.length)}="${attrVal}"`;
          }
        }
      }
      return attrStr;
    }
    function isStopNode(jPath, options) {
      jPath = jPath.substr(0, jPath.length - options.textNodeName.length - 1);
      let tagName = jPath.substr(jPath.lastIndexOf(".") + 1);
      for (let index in options.stopNodes) {
        if (options.stopNodes[index] === jPath || options.stopNodes[index] === "*." + tagName) return true;
      }
      return false;
    }
    function replaceEntitiesValue(textValue, options) {
      if (textValue && textValue.length > 0 && options.processEntities) {
        for (let i = 0; i < options.entities.length; i++) {
          const entity = options.entities[i];
          textValue = textValue.replace(entity.regex, entity.val);
        }
      }
      return textValue;
    }
    module2.exports = toXml;
  }
});

// node_modules/fast-xml-parser/src/xmlbuilder/json2xml.js
var require_json2xml = __commonJS({
  "node_modules/fast-xml-parser/src/xmlbuilder/json2xml.js"(exports2, module2) {
    "use strict";
    var buildFromOrderedJs = require_orderedJs2Xml();
    var getIgnoreAttributesFn = require_ignoreAttributes();
    var defaultOptions = {
      attributeNamePrefix: "@_",
      attributesGroupName: false,
      textNodeName: "#text",
      ignoreAttributes: true,
      cdataPropName: false,
      format: false,
      indentBy: "  ",
      suppressEmptyNode: false,
      suppressUnpairedNode: true,
      suppressBooleanAttributes: true,
      tagValueProcessor: function(key, a) {
        return a;
      },
      attributeValueProcessor: function(attrName, a) {
        return a;
      },
      preserveOrder: false,
      commentPropName: false,
      unpairedTags: [],
      entities: [
        { regex: new RegExp("&", "g"), val: "&amp;" },
        //it must be on top
        { regex: new RegExp(">", "g"), val: "&gt;" },
        { regex: new RegExp("<", "g"), val: "&lt;" },
        { regex: new RegExp("'", "g"), val: "&apos;" },
        { regex: new RegExp('"', "g"), val: "&quot;" }
      ],
      processEntities: true,
      stopNodes: [],
      // transformTagName: false,
      // transformAttributeName: false,
      oneListGroup: false
    };
    function Builder(options) {
      this.options = Object.assign({}, defaultOptions, options);
      if (this.options.ignoreAttributes === true || this.options.attributesGroupName) {
        this.isAttribute = function() {
          return false;
        };
      } else {
        this.ignoreAttributesFn = getIgnoreAttributesFn(this.options.ignoreAttributes);
        this.attrPrefixLen = this.options.attributeNamePrefix.length;
        this.isAttribute = isAttribute;
      }
      this.processTextOrObjNode = processTextOrObjNode;
      if (this.options.format) {
        this.indentate = indentate;
        this.tagEndChar = ">\n";
        this.newLine = "\n";
      } else {
        this.indentate = function() {
          return "";
        };
        this.tagEndChar = ">";
        this.newLine = "";
      }
    }
    Builder.prototype.build = function(jObj) {
      if (this.options.preserveOrder) {
        return buildFromOrderedJs(jObj, this.options);
      } else {
        if (Array.isArray(jObj) && this.options.arrayNodeName && this.options.arrayNodeName.length > 1) {
          jObj = {
            [this.options.arrayNodeName]: jObj
          };
        }
        return this.j2x(jObj, 0, []).val;
      }
    };
    Builder.prototype.j2x = function(jObj, level, ajPath) {
      let attrStr = "";
      let val = "";
      const jPath = ajPath.join(".");
      for (let key in jObj) {
        if (!Object.prototype.hasOwnProperty.call(jObj, key)) continue;
        if (typeof jObj[key] === "undefined") {
          if (this.isAttribute(key)) {
            val += "";
          }
        } else if (jObj[key] === null) {
          if (this.isAttribute(key)) {
            val += "";
          } else if (key === this.options.cdataPropName) {
            val += "";
          } else if (key[0] === "?") {
            val += this.indentate(level) + "<" + key + "?" + this.tagEndChar;
          } else {
            val += this.indentate(level) + "<" + key + "/" + this.tagEndChar;
          }
        } else if (jObj[key] instanceof Date) {
          val += this.buildTextValNode(jObj[key], key, "", level);
        } else if (typeof jObj[key] !== "object") {
          const attr = this.isAttribute(key);
          if (attr && !this.ignoreAttributesFn(attr, jPath)) {
            attrStr += this.buildAttrPairStr(attr, "" + jObj[key]);
          } else if (!attr) {
            if (key === this.options.textNodeName) {
              let newval = this.options.tagValueProcessor(key, "" + jObj[key]);
              val += this.replaceEntitiesValue(newval);
            } else {
              val += this.buildTextValNode(jObj[key], key, "", level);
            }
          }
        } else if (Array.isArray(jObj[key])) {
          const arrLen = jObj[key].length;
          let listTagVal = "";
          let listTagAttr = "";
          for (let j = 0; j < arrLen; j++) {
            const item = jObj[key][j];
            if (typeof item === "undefined") {
            } else if (item === null) {
              if (key[0] === "?") val += this.indentate(level) + "<" + key + "?" + this.tagEndChar;
              else val += this.indentate(level) + "<" + key + "/" + this.tagEndChar;
            } else if (typeof item === "object") {
              if (this.options.oneListGroup) {
                const result = this.j2x(item, level + 1, ajPath.concat(key));
                listTagVal += result.val;
                if (this.options.attributesGroupName && item.hasOwnProperty(this.options.attributesGroupName)) {
                  listTagAttr += result.attrStr;
                }
              } else {
                listTagVal += this.processTextOrObjNode(item, key, level, ajPath);
              }
            } else {
              if (this.options.oneListGroup) {
                let textValue = this.options.tagValueProcessor(key, item);
                textValue = this.replaceEntitiesValue(textValue);
                listTagVal += textValue;
              } else {
                listTagVal += this.buildTextValNode(item, key, "", level);
              }
            }
          }
          if (this.options.oneListGroup) {
            listTagVal = this.buildObjectNode(listTagVal, key, listTagAttr, level);
          }
          val += listTagVal;
        } else {
          if (this.options.attributesGroupName && key === this.options.attributesGroupName) {
            const Ks = Object.keys(jObj[key]);
            const L = Ks.length;
            for (let j = 0; j < L; j++) {
              attrStr += this.buildAttrPairStr(Ks[j], "" + jObj[key][Ks[j]]);
            }
          } else {
            val += this.processTextOrObjNode(jObj[key], key, level, ajPath);
          }
        }
      }
      return { attrStr, val };
    };
    Builder.prototype.buildAttrPairStr = function(attrName, val) {
      val = this.options.attributeValueProcessor(attrName, "" + val);
      val = this.replaceEntitiesValue(val);
      if (this.options.suppressBooleanAttributes && val === "true") {
        return " " + attrName;
      } else return " " + attrName + '="' + val + '"';
    };
    function processTextOrObjNode(object, key, level, ajPath) {
      const result = this.j2x(object, level + 1, ajPath.concat(key));
      if (object[this.options.textNodeName] !== void 0 && Object.keys(object).length === 1) {
        return this.buildTextValNode(object[this.options.textNodeName], key, result.attrStr, level);
      } else {
        return this.buildObjectNode(result.val, key, result.attrStr, level);
      }
    }
    Builder.prototype.buildObjectNode = function(val, key, attrStr, level) {
      if (val === "") {
        if (key[0] === "?") return this.indentate(level) + "<" + key + attrStr + "?" + this.tagEndChar;
        else {
          return this.indentate(level) + "<" + key + attrStr + this.closeTag(key) + this.tagEndChar;
        }
      } else {
        let tagEndExp = "</" + key + this.tagEndChar;
        let piClosingChar = "";
        if (key[0] === "?") {
          piClosingChar = "?";
          tagEndExp = "";
        }
        if ((attrStr || attrStr === "") && val.indexOf("<") === -1) {
          return this.indentate(level) + "<" + key + attrStr + piClosingChar + ">" + val + tagEndExp;
        } else if (this.options.commentPropName !== false && key === this.options.commentPropName && piClosingChar.length === 0) {
          const safeVal = String(val).replace(/--/g, "- -").replace(/-$/, "- ");
          return this.indentate(level) + `<!--${safeVal}-->` + this.newLine;
        } else {
          return this.indentate(level) + "<" + key + attrStr + piClosingChar + this.tagEndChar + val + this.indentate(level) + tagEndExp;
        }
      }
    };
    Builder.prototype.closeTag = function(key) {
      let closeTag = "";
      if (this.options.unpairedTags.indexOf(key) !== -1) {
        if (!this.options.suppressUnpairedNode) closeTag = "/";
      } else if (this.options.suppressEmptyNode) {
        closeTag = "/";
      } else {
        closeTag = `></${key}`;
      }
      return closeTag;
    };
    Builder.prototype.buildTextValNode = function(val, key, attrStr, level) {
      if (this.options.cdataPropName !== false && key === this.options.cdataPropName) {
        const safeVal = String(val).replace(/\]\]>/g, "]]]]><![CDATA[>");
        return this.indentate(level) + `<![CDATA[${safeVal}]]>` + this.newLine;
      } else if (this.options.commentPropName !== false && key === this.options.commentPropName) {
        const safeVal = String(val).replace(/--/g, "- -").replace(/-$/, "- ");
        return this.indentate(level) + `<!--${safeVal}-->` + this.newLine;
      } else if (key[0] === "?") {
        return this.indentate(level) + "<" + key + attrStr + "?" + this.tagEndChar;
      } else {
        let textValue = this.options.tagValueProcessor(key, val);
        textValue = this.replaceEntitiesValue(textValue);
        if (textValue === "") {
          return this.indentate(level) + "<" + key + attrStr + this.closeTag(key) + this.tagEndChar;
        } else {
          return this.indentate(level) + "<" + key + attrStr + ">" + textValue + "</" + key + this.tagEndChar;
        }
      }
    };
    Builder.prototype.replaceEntitiesValue = function(textValue) {
      if (textValue && textValue.length > 0 && this.options.processEntities) {
        for (let i = 0; i < this.options.entities.length; i++) {
          const entity = this.options.entities[i];
          textValue = textValue.replace(entity.regex, entity.val);
        }
      }
      return textValue;
    };
    function indentate(level) {
      return this.options.indentBy.repeat(level);
    }
    function isAttribute(name) {
      if (name.startsWith(this.options.attributeNamePrefix) && name !== this.options.textNodeName) {
        return name.substr(this.attrPrefixLen);
      } else {
        return false;
      }
    }
    module2.exports = Builder;
  }
});

// node_modules/fast-xml-parser/src/fxp.js
var require_fxp = __commonJS({
  "node_modules/fast-xml-parser/src/fxp.js"(exports2, module2) {
    "use strict";
    var validator = require_validator();
    var XMLParser2 = require_XMLParser();
    var XMLBuilder = require_json2xml();
    module2.exports = {
      XMLParser: XMLParser2,
      XMLValidator: validator,
      XMLBuilder
    };
  }
});

// src/cli.ts
var cli_exports = {};
__export(cli_exports, {
  collectUntrackedDiffFiles: () => collectUntrackedDiffFiles,
  runCli: () => runCli
});
module.exports = __toCommonJS(cli_exports);
var import_node_child_process = require("node:child_process");
var import_node_fs3 = require("node:fs");
var import_node_path3 = require("node:path");

// src/bloatScanner.ts
var import_node_fs = require("node:fs");
var import_node_path = require("node:path");
var TEST_FILE_PATTERNS = [
  /(^|\/)(__tests__|tests?|specs?|e2e|integration)(\/|$)/i,
  /\.(test|spec)\.[cm]?[jt]sx?$/i,
  /(^|\/)test_[^/]+\.py$/i,
  /_test\.(py|go|rs|rb)$/i,
  /Test\.(java|kt|scala|cs)$/i,
  /Tests\.(cs|swift)$/i
];
var FIXTURE_EXTENSIONS = /* @__PURE__ */ new Set([
  ".snap",
  ".json",
  ".csv",
  ".xml",
  ".sql",
  ".har",
  ".txt",
  ".yaml",
  ".yml"
]);
var FIXTURE_PATH_PATTERN = /(^|\/)(__snapshots__|fixtures?|testdata|mocks?|snapshots?)(\/|$)|\.snap$/i;
var NON_SOURCE_EXTENSIONS = /* @__PURE__ */ new Set([
  ".md",
  ".mdx",
  ".txt",
  ".json",
  ".lock",
  ".yaml",
  ".yml",
  ".toml",
  ".svg",
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".ico",
  ".snap",
  ".csv"
]);
var HASH_COMMENT_EXTENSIONS = /* @__PURE__ */ new Set([".py", ".rb", ".sh", ".bash", ".zsh", ".pl", ".r"]);
var INLINE_IGNORE_REGEX = /ci-bloat-guard-ignore(?!-next-line)\b/i;
var NEXT_LINE_IGNORE_REGEX = /ci-bloat-guard-ignore-next-line\b/i;
var SLEEP_PATTERNS = [
  { regex: /\btime\.sleep\s*\(/, label: "time.sleep()" },
  { regex: /\basyncio\.sleep\s*\(/, label: "asyncio.sleep()" },
  { regex: /\bThread\.sleep\s*\(/, label: "Thread.sleep()" },
  { regex: /\btime\.Sleep\s*\(/, label: "time.Sleep()" },
  { regex: /\bpage\.waitForTimeout\s*\(/, label: "page.waitForTimeout()" },
  { regex: /\bcy\.wait\s*\(\s*\d+\s*\)/, label: "cy.wait(<ms>)" },
  {
    regex: /\bsetTimeout\s*\([\s\S]*,\s*(\d{3,})\s*\)/,
    label: "setTimeout(..., >=500ms)"
  }
];
var NETWORK_CALL_REGEX = /\b(?:fetch|axios\.(?:get|post|put|patch|delete|request)|requests\.(?:get|post|put|patch|delete|request)|httpx\.(?:get|post|put|patch|delete|request)|http\.(?:Get|Post|Head)|urllib\.request\.urlopen)\s*\(\s*[`'"]https?:\/\/([^`'"\s/]+)/g;
var LOCAL_OR_MOCK_HOSTS = /* @__PURE__ */ new Set([
  "localhost",
  "127.0.0.1",
  "0.0.0.0",
  "::1",
  "example.com",
  "example.org",
  "test.local"
]);
var MOCK_CONTEXT_HINT = /\b(mock|stub|nock|msw|intercept|responses\.add|httpretty|wiremock|vi\.fn|jest\.fn|fake)\b/i;
function isTestFile(filename) {
  const normalized = filename.replace(/\\/g, "/");
  return TEST_FILE_PATTERNS.some((p) => p.test(normalized));
}
function isFixtureOrSnapshotFile(filename) {
  const normalized = filename.replace(/\\/g, "/");
  const ext = (0, import_node_path.extname)(normalized).toLowerCase();
  return FIXTURE_EXTENSIONS.has(ext) && FIXTURE_PATH_PATTERN.test(normalized);
}
function isSourceCodeFile(filename) {
  const normalized = filename.replace(/\\/g, "/");
  if (isTestFile(normalized) || isFixtureOrSnapshotFile(normalized)) {
    return false;
  }
  if (normalized.startsWith(".github/") || normalized.startsWith("docs/")) {
    return false;
  }
  const ext = (0, import_node_path.extname)(normalized).toLowerCase();
  return ext.length > 0 && !NON_SOURCE_EXTENSIONS.has(ext);
}
function extractAddedLinesFromPatch(patch) {
  const lines = patch.split(/\r?\n/);
  const added = [];
  let currentNewLine = 0;
  let inHunk = false;
  for (const line of lines) {
    const hunkMatch = line.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    if (hunkMatch) {
      currentNewLine = Number.parseInt(hunkMatch[1], 10);
      inHunk = true;
      continue;
    }
    if (!inHunk) {
      continue;
    }
    if (line.startsWith("+")) {
      added.push({
        lineNumber: currentNewLine,
        content: line.slice(1)
      });
      currentNewLine += 1;
    } else if (line.startsWith("-")) {
    } else if (line.startsWith("\\")) {
    } else if (currentNewLine > 0) {
      currentNewLine += 1;
    }
  }
  return added;
}
function maskStringsAndComments(addedLines, filename) {
  const ext = (0, import_node_path.extname)(filename).toLowerCase();
  const usesHashComment = HASH_COMMENT_EXTENSIONS.has(ext);
  let inBlockComment = false;
  let inBacktick = false;
  let tripleQuote = null;
  let prevLineNumber = -1;
  const maskedLines = [];
  for (const entry of addedLines) {
    if (prevLineNumber !== -1 && entry.lineNumber !== prevLineNumber + 1) {
      inBlockComment = false;
      inBacktick = false;
      tripleQuote = null;
    }
    prevLineNumber = entry.lineNumber;
    const line = entry.content;
    const out = new Array(line.length).fill(" ");
    let inSingleQuote = false;
    let inDoubleQuote = false;
    let i = 0;
    while (i < line.length) {
      const ch = line[i];
      const next = line[i + 1] ?? "";
      const next3 = line.slice(i, i + 3);
      if (inBlockComment) {
        if (ch === "*" && next === "/") {
          inBlockComment = false;
          i += 2;
        } else {
          i += 1;
        }
        continue;
      }
      if (tripleQuote) {
        if (ch === "\\") {
          i += 2;
        } else if (next3 === tripleQuote) {
          tripleQuote = null;
          i += 3;
        } else {
          i += 1;
        }
        continue;
      }
      if (inBacktick) {
        if (ch === "\\") {
          i += 2;
        } else if (ch === "`") {
          inBacktick = false;
          i += 1;
        } else {
          i += 1;
        }
        continue;
      }
      if (inSingleQuote) {
        if (ch === "\\") {
          i += 2;
        } else if (ch === "'") {
          inSingleQuote = false;
          i += 1;
        } else {
          i += 1;
        }
        continue;
      }
      if (inDoubleQuote) {
        if (ch === "\\") {
          i += 2;
        } else if (ch === '"') {
          inDoubleQuote = false;
          i += 1;
        } else {
          i += 1;
        }
        continue;
      }
      if (usesHashComment && ch === "#") {
        break;
      }
      if (!usesHashComment && ch === "/" && next === "/") {
        break;
      }
      if (!usesHashComment && ch === "/" && next === "*") {
        inBlockComment = true;
        i += 2;
        continue;
      }
      if (usesHashComment && (next3 === '"""' || next3 === "'''")) {
        tripleQuote = next3;
        i += 3;
        continue;
      }
      if (!usesHashComment && ch === "`") {
        inBacktick = true;
        i += 1;
        continue;
      }
      if (ch === "'") {
        inSingleQuote = true;
        i += 1;
        continue;
      }
      if (ch === '"') {
        inDoubleQuote = true;
        i += 1;
        continue;
      }
      out[i] = ch;
      i += 1;
    }
    maskedLines.push(out.join(""));
  }
  return maskedLines;
}
function isCommentLine(content) {
  const trimmed = content.trim();
  return trimmed.startsWith("//") || trimmed.startsWith("#") || trimmed.startsWith("/*") || trimmed.startsWith("*") || trimmed.startsWith('"""') || trimmed.startsWith("'''");
}
function normalizeTestBody(lines) {
  return lines.map((line) => line.trim()).filter((line) => line.length > 0 && !isCommentLine(line)).join("\n").replace(/(["'`])(?:\\.|(?!\1).)*\1/g, "<STR>").replace(/\b\d+(?:\.\d+)?\b/g, "<NUM>").replace(/\s+/g, " ").trim();
}
function extractAddedTestBlocks(addedLines) {
  const blocks = [];
  const testHeaderRegex = /^\s*(?:(?:it|test)(?:\.(?:only|skip|concurrent))?\s*\(\s*['"`]([^'"`]+)['"`]|def\s+(test_[a-zA-Z0-9_]+)\s*\(|func\s+(Test[a-zA-Z0-9_]+)\s*\()/;
  let current = null;
  let lastLineNumber = -1;
  for (const entry of addedLines) {
    const isContiguous = lastLineNumber === -1 || entry.lineNumber === lastLineNumber + 1;
    const match = entry.content.match(testHeaderRegex);
    if (match) {
      if (current && current.bodyLines.length >= 4) {
        blocks.push(current);
      }
      current = {
        name: match[1] || match[2] || match[3] || "unnamed-test",
        startLine: entry.lineNumber,
        bodyLines: []
      };
    } else if (current) {
      if (!isContiguous) {
        if (current.bodyLines.length >= 4) {
          blocks.push(current);
        }
        current = null;
      } else {
        current.bodyLines.push(entry.content);
      }
    }
    lastLineNumber = entry.lineNumber;
  }
  if (current && current.bodyLines.length >= 4) {
    blocks.push(current);
  }
  return blocks;
}
function scanPullRequestDiff(files, options) {
  const findings = [];
  let testFilesChanged = 0;
  let addedTestLines = 0;
  let addedSourceLines = 0;
  const duplicateBodyMap = /* @__PURE__ */ new Map();
  for (const file of files) {
    const isFixture = isFixtureOrSnapshotFile(file.filename);
    const isTest = !isFixture && isTestFile(file.filename);
    if (isTest) {
      testFilesChanged += 1;
      addedTestLines += file.additions;
    } else if (!isFixture && isSourceCodeFile(file.filename)) {
      addedSourceLines += file.additions;
    }
    if (isFixture && file.status !== "removed") {
      let sizeBytes = file.sizeBytes ?? 0;
      if (sizeBytes === 0 && options.cwd) {
        const diskPath = (0, import_node_path.resolve)(options.cwd, file.filename);
        if ((0, import_node_fs.existsSync)(diskPath) && (0, import_node_fs.statSync)(diskPath).isFile()) {
          sizeBytes = (0, import_node_fs.statSync)(diskPath).size;
        }
      }
      if (sizeBytes === 0 && file.patch) {
        const addedBytes = extractAddedLinesFromPatch(file.patch).reduce(
          (acc, l) => acc + Buffer.byteLength(l.content, "utf8") + 1,
          0
        );
        sizeBytes = addedBytes;
      }
      const sizeKb = Math.round(sizeBytes / 1024 * 10) / 10;
      if (sizeKb > options.maxFixtureKb) {
        findings.push({
          ruleId: "oversized-fixture",
          severity: sizeKb > options.maxFixtureKb * 3 ? "high" : "medium",
          file: file.filename,
          message: `Fixture/snapshot file is ${sizeKb} KB (limit: ${options.maxFixtureKb} KB).`,
          suggestion: "Trim unnecessary fields, generate synthetic fixtures programmatically, or replace broad snapshots with targeted assertions."
        });
      }
    }
    if (!isTest || !file.patch) {
      continue;
    }
    const addedLines = extractAddedLinesFromPatch(file.patch);
    const codeOnlyLines = maskStringsAndComments(addedLines, file.filename);
    for (let idx = 0; idx < addedLines.length; idx += 1) {
      const entry = addedLines[idx];
      const codeOnly = codeOnlyLines[idx] ?? "";
      const prevEntry = idx > 0 ? addedLines[idx - 1] : null;
      if (INLINE_IGNORE_REGEX.test(entry.content)) {
        continue;
      }
      if (prevEntry && prevEntry.lineNumber === entry.lineNumber - 1 && NEXT_LINE_IGNORE_REGEX.test(prevEntry.content)) {
        continue;
      }
      if (codeOnly.trim().length === 0) {
        continue;
      }
      for (const pattern of SLEEP_PATTERNS) {
        const match = codeOnly.match(pattern.regex);
        if (!match) {
          continue;
        }
        if (pattern.label.startsWith("setTimeout")) {
          const delayMs = Number.parseInt(match[1] ?? "0", 10);
          if (delayMs < 500) {
            continue;
          }
        }
        findings.push({
          ruleId: "hardcoded-sleep",
          severity: "high",
          file: file.filename,
          line: entry.lineNumber,
          message: `Hardcoded delay detected in test (${pattern.label}).`,
          suggestion: "Use fake timers, explicit condition polling (waitFor), or event-driven synchronization instead of fixed sleeps.",
          snippet: entry.content.trim().slice(0, 120)
        });
        break;
      }
      if (!MOCK_CONTEXT_HINT.test(codeOnly)) {
        for (const netMatch of entry.content.matchAll(NETWORK_CALL_REGEX)) {
          const matchIndex = netMatch.index ?? -1;
          if (matchIndex < 0 || codeOnly[matchIndex] === " ") {
            continue;
          }
          const host = (netMatch[1] ?? "").split(":")[0].toLowerCase();
          if (host && !LOCAL_OR_MOCK_HOSTS.has(host) && !host.endsWith(".local")) {
            findings.push({
              ruleId: "unmocked-network",
              severity: "high",
              file: file.filename,
              line: entry.lineNumber,
              message: `Potentially unmocked external HTTP call to "${host}" inside a test.`,
              suggestion: "Mock external HTTP dependencies (e.g., MSW, nock, responses, httptest) so CI runs stay fast and deterministic.",
              snippet: entry.content.trim().slice(0, 120)
            });
            break;
          }
        }
      }
    }
    const blocks = extractAddedTestBlocks(addedLines);
    for (const block of blocks) {
      const signature = normalizeTestBody(block.bodyLines);
      if (signature.length < 40) {
        continue;
      }
      const list = duplicateBodyMap.get(signature) ?? [];
      list.push({ file: file.filename, name: block.name, line: block.startLine });
      duplicateBodyMap.set(signature, list);
    }
  }
  for (const occurrences of duplicateBodyMap.values()) {
    if (occurrences.length >= 2) {
      const first = occurrences[0];
      const others = occurrences.slice(1, 4).map((o) => `"${o.name}" (L${o.line})`).join(", ");
      findings.push({
        ruleId: "duplicate-test-block",
        severity: occurrences.length >= 3 ? "high" : "medium",
        file: first.file,
        line: first.line,
        message: `${occurrences.length} near-identical test blocks added ("${first.name}" matches ${others}).`,
        suggestion: "Consolidate repetitive cases into table-driven / parameterized tests (e.g., test.each, @pytest.mark.parametrize)."
      });
    }
  }
  let testToSourceRatio = null;
  if (addedSourceLines > 0 && addedTestLines > 0) {
    testToSourceRatio = Math.round(addedTestLines / addedSourceLines * 10) / 10;
    if (addedTestLines >= options.minTestLinesForRatio && testToSourceRatio > options.maxTestToSrcRatio) {
      findings.push({
        ruleId: "test-to-source-ratio",
        severity: "low",
        file: "(PR-wide)",
        message: `Added ${addedTestLines} test lines vs ${addedSourceLines} source lines (${testToSourceRatio}x, threshold: ${options.maxTestToSrcRatio}x).`,
        suggestion: "Review AI-generated tests for redundant assertions or boilerplate cases that add CI runtime without new branch coverage."
      });
    }
  }
  return {
    filesScanned: files.length,
    testFilesChanged,
    addedTestLines,
    addedSourceLines,
    testToSourceRatio,
    findings
  };
}
function parseRawUnifiedDiff(rawDiff) {
  const sections = rawDiff.split(/^diff --git /m).filter((s) => s.trim().length > 0);
  const files = [];
  for (const section of sections) {
    const lines = section.split(/\r?\n/);
    const header = lines[0] ?? "";
    const pathMatch = header.match(/^a\/(.+?)\s+b\/(.+)$/);
    if (!pathMatch) {
      continue;
    }
    const filename = pathMatch[2];
    const isDeleted = lines.some((l) => l.startsWith("deleted file mode"));
    const isNew = lines.some((l) => l.startsWith("new file mode"));
    const hunkStartIdx = lines.findIndex((l) => l.startsWith("@@ "));
    const patch = hunkStartIdx >= 0 ? lines.slice(hunkStartIdx).join("\n") : "";
    let additions = 0;
    let deletions = 0;
    if (patch) {
      let inHunk = false;
      for (const l of patch.split("\n")) {
        if (l.startsWith("@@ ")) {
          inHunk = true;
          continue;
        }
        if (!inHunk) {
          continue;
        }
        if (l.startsWith("+")) {
          additions += 1;
        } else if (l.startsWith("-")) {
          deletions += 1;
        }
      }
    }
    files.push({
      filename,
      status: isDeleted ? "removed" : isNew ? "added" : "modified",
      additions,
      deletions,
      patch
    });
  }
  return files;
}

// src/testReportParser.ts
var import_node_fs2 = require("node:fs");
var import_node_path2 = require("node:path");
var import_fast_xml_parser = __toESM(require_fxp());
var xmlParser = new import_fast_xml_parser.XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  allowBooleanAttributes: true,
  parseAttributeValue: false,
  trimValues: true
});
function toArray(val) {
  if (val === void 0 || val === null) {
    return [];
  }
  return Array.isArray(val) ? val : [val];
}
function splitReportPaths(raw) {
  const results = [];
  let current = "";
  let braceDepth = 0;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === "{") {
      braceDepth += 1;
      current += ch;
    } else if (ch === "}") {
      braceDepth = Math.max(0, braceDepth - 1);
      current += ch;
    } else if (ch === "\n" || ch === "\r" || ch === "," && braceDepth === 0) {
      const trimmed = current.trim();
      if (trimmed) {
        results.push(trimmed);
      }
      current = "";
    } else {
      current += ch;
    }
  }
  const tail = current.trim();
  if (tail) {
    results.push(tail);
  }
  return results;
}
function expandBraces(pattern) {
  const start = pattern.indexOf("{");
  if (start === -1) {
    return [pattern];
  }
  let depth = 0;
  let end = -1;
  const options = [];
  let optionStart = start + 1;
  for (let i = start; i < pattern.length; i += 1) {
    const ch = pattern[i];
    if (ch === "{") {
      depth += 1;
    } else if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        options.push(pattern.slice(optionStart, i));
        end = i;
        break;
      }
    } else if (ch === "," && depth === 1) {
      options.push(pattern.slice(optionStart, i));
      optionStart = i + 1;
    }
  }
  if (end === -1 || options.length === 0) {
    return [pattern];
  }
  const prefix = pattern.slice(0, start);
  const suffix = pattern.slice(end + 1);
  const expanded = [];
  for (const opt of options) {
    for (const sub of expandBraces(`${prefix}${opt}${suffix}`)) {
      expanded.push(sub);
    }
  }
  return expanded;
}
function globToRegExp(pattern) {
  const normalized = pattern.replace(/\\/g, "/").replace(/^\.\//, "");
  let regexStr = "^";
  let i = 0;
  while (i < normalized.length) {
    const ch = normalized[i];
    if (ch === "*" && normalized[i + 1] === "*") {
      if (normalized[i + 2] === "/") {
        regexStr += "(?:.*/)?";
        i += 3;
      } else {
        regexStr += ".*";
        i += 2;
      }
    } else if (ch === "*") {
      regexStr += "[^/]*";
      i += 1;
    } else if (ch === "?") {
      regexStr += "[^/]";
      i += 1;
    } else if (/[.+^${}()|[\]\\]/.test(ch)) {
      regexStr += `\\${ch}`;
      i += 1;
    } else {
      regexStr += ch;
      i += 1;
    }
  }
  regexStr += "$";
  return new RegExp(regexStr);
}
function walkFiles(dir, ignoreDirs = /* @__PURE__ */ new Set(["node_modules", ".git", "dist"])) {
  const results = [];
  if (!(0, import_node_fs2.existsSync)(dir)) {
    return results;
  }
  for (const entry of (0, import_node_fs2.readdirSync)(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (ignoreDirs.has(entry.name)) {
        continue;
      }
      results.push(...walkFiles((0, import_node_path2.join)(dir, entry.name), ignoreDirs));
    } else if (entry.isFile()) {
      results.push((0, import_node_path2.join)(dir, entry.name));
    }
  }
  return results;
}
function resolveReportFiles(patterns, cwd = process.cwd()) {
  const resolved = /* @__PURE__ */ new Set();
  let allFilesCache = null;
  for (const rawPattern of patterns) {
    const trimmed = rawPattern.trim();
    if (!trimmed) {
      continue;
    }
    for (const pattern of expandBraces(trimmed)) {
      const hasGlob = /[*?]/.test(pattern);
      if (!hasGlob) {
        const fullPath = (0, import_node_path2.resolve)(cwd, pattern);
        if ((0, import_node_fs2.existsSync)(fullPath) && (0, import_node_fs2.statSync)(fullPath).isFile()) {
          resolved.add(fullPath);
        }
        continue;
      }
      if (!allFilesCache) {
        allFilesCache = walkFiles(cwd);
      }
      const regex = globToRegExp(pattern);
      for (const filePath of allFilesCache) {
        const rel = (0, import_node_path2.relative)(cwd, filePath).replace(/\\/g, "/");
        if (regex.test(rel)) {
          resolved.add(filePath);
        }
      }
    }
  }
  return Array.from(resolved).sort();
}
function parseJunitXml(xmlContent) {
  const parsed = xmlParser.parse(xmlContent);
  const cases = [];
  function extractSuite(suiteNode, parentSuiteName = "") {
    const suiteName = String(suiteNode["@_name"] ?? parentSuiteName ?? "default-suite").trim() || "default-suite";
    const suiteFile = suiteNode["@_file"] ? String(suiteNode["@_file"]) : void 0;
    for (const tc of toArray(
      suiteNode.testcase
    )) {
      if (!tc || typeof tc !== "object") {
        continue;
      }
      const name = String(tc["@_name"] ?? "unnamed test").trim();
      const className = tc["@_classname"] ? String(tc["@_classname"]) : suiteName;
      const file = tc["@_file"] ? String(tc["@_file"]) : suiteFile;
      const timeSec = Number.parseFloat(String(tc["@_time"] ?? "0"));
      const durationMs = Number.isFinite(timeSec) && timeSec >= 0 ? Math.round(timeSec * 1e3) : 0;
      let status = "passed";
      if ("failure" in tc || "error" in tc) {
        status = "failed";
      } else if ("skipped" in tc) {
        status = "skipped";
      }
      cases.push({
        name,
        suite: className,
        file,
        durationMs,
        status
      });
    }
    for (const nested of toArray(
      suiteNode.testsuite
    )) {
      if (nested && typeof nested === "object") {
        extractSuite(nested, suiteName);
      }
    }
  }
  if (parsed.testsuites && typeof parsed.testsuites === "object") {
    const root = parsed.testsuites;
    for (const suite of toArray(
      root.testsuite
    )) {
      if (suite && typeof suite === "object") {
        extractSuite(suite);
      }
    }
  } else if (parsed.testsuite && typeof parsed.testsuite === "object") {
    extractSuite(parsed.testsuite);
  }
  return cases;
}
function parseJestOrVitestJson(jsonContent) {
  const parsed = JSON.parse(jsonContent);
  const cases = [];
  for (const fileResult of parsed.testResults ?? []) {
    const fileName = fileResult.name ?? "unknown-file";
    for (const assertion of fileResult.assertionResults ?? []) {
      const ancestors = assertion.ancestorTitles ?? [];
      const suite = ancestors.length > 0 ? ancestors.join(" > ") : fileName;
      const name = assertion.title || assertion.fullName || "unnamed test";
      const rawDuration = assertion.duration ?? 0;
      const durationMs = typeof rawDuration === "number" && Number.isFinite(rawDuration) && rawDuration >= 0 ? Math.round(rawDuration) : 0;
      let status = "passed";
      if (assertion.status === "failed") {
        status = "failed";
      } else if (assertion.status === "pending" || assertion.status === "skipped" || assertion.status === "todo") {
        status = "skipped";
      }
      cases.push({
        name,
        suite,
        file: fileName,
        durationMs,
        status
      });
    }
  }
  return cases;
}
function parseTestReports(options) {
  const files = resolveReportFiles(options.patterns, options.cwd);
  if (files.length === 0) {
    return null;
  }
  const allCases = [];
  const parsedFiles = [];
  const baseCwd = options.cwd ?? process.cwd();
  for (const filePath of files) {
    const content = (0, import_node_fs2.readFileSync)(filePath, "utf8");
    const ext = (0, import_node_path2.extname)(filePath).toLowerCase();
    let parsed = [];
    if (ext === ".xml" || content.trimStart().startsWith("<")) {
      parsed = parseJunitXml(content);
    } else if (ext === ".json" || content.trimStart().startsWith("{")) {
      parsed = parseJestOrVitestJson(content);
    }
    if (parsed.length > 0) {
      allCases.push(...parsed);
      parsedFiles.push((0, import_node_path2.relative)(baseCwd, filePath).replace(/\\/g, "/"));
    }
  }
  if (parsedFiles.length === 0) {
    return null;
  }
  const totalTests = allCases.length;
  const failedTests = allCases.filter((c) => c.status === "failed").length;
  const skippedTests = allCases.filter((c) => c.status === "skipped").length;
  const totalDurationMs = allCases.reduce((sum, c) => sum + c.durationMs, 0);
  const slowTestsCount = allCases.filter(
    (c) => c.durationMs >= options.slowTestThresholdMs
  ).length;
  const sorted = [...allCases].sort((a, b) => b.durationMs - a.durationMs);
  const slowestTests = sorted.slice(0, Math.max(1, options.topSlowTests));
  return {
    filesParsed: parsedFiles,
    totalTests,
    failedTests,
    skippedTests,
    totalDurationMs,
    slowTestsCount,
    slowTestThresholdMs: options.slowTestThresholdMs,
    slowestTests
  };
}

// src/budget.ts
function evaluateBudgetGates(ci, bloat, thresholds) {
  const violations = [];
  if (thresholds.maxDurationIncreasePct > 0 && ci.baseline && ci.baseline.durationDeltaPct > thresholds.maxDurationIncreasePct) {
    violations.push({
      gate: "duration-increase",
      message: `CI duration increased by +${ci.baseline.durationDeltaPct}% over \`${ci.baseline.baseBranch}\` baseline (limit: +${thresholds.maxDurationIncreasePct}%).`
    });
  }
  if (thresholds.maxCostUsd > 0 && ci.currentRun && ci.currentRun.totalEstimatedCostUsd > thresholds.maxCostUsd) {
    violations.push({
      gate: "max-cost",
      message: `Estimated CI compute cost is $${ci.currentRun.totalEstimatedCostUsd.toFixed(4)} (limit: $${thresholds.maxCostUsd.toFixed(4)}).`
    });
  }
  if (thresholds.maxBloatFindings >= 0 && bloat) {
    const highSeverityCount = bloat.findings.filter((f) => f.severity === "high").length;
    if (highSeverityCount > thresholds.maxBloatFindings) {
      violations.push({
        gate: "bloat-findings",
        message: `Detected ${highSeverityCount} high-severity test bloat findings (limit: ${thresholds.maxBloatFindings}).`
      });
    }
  }
  return {
    exceeded: violations.length > 0,
    violations
  };
}

// src/reporter.ts
var STICKY_COMMENT_MARKER = "<!-- ci-bloat-guard -->";
function formatDurationSec(seconds) {
  const abs = Math.abs(Math.round(seconds));
  const mins = Math.floor(abs / 60);
  const secs = abs % 60;
  const sign = seconds < 0 ? "-" : "";
  if (mins === 0) {
    return `${sign}${secs}s`;
  }
  return `${sign}${mins}m ${secs}s`;
}
function formatDurationMs(ms) {
  if (ms < 1e3) {
    return `${Math.round(ms)}ms`;
  }
  return `${(ms / 1e3).toFixed(2)}s`;
}
function formatSignedDelta(value, suffix = "") {
  const sign = value > 0 ? "+" : "";
  return `${sign}${value}${suffix}`;
}
function formatUsd(value, signed = false) {
  const sign = signed && value > 0 ? "+" : value < 0 ? "-" : "";
  return `${sign}$${Math.abs(value).toFixed(4)}`;
}
function escapeCell(input) {
  return input.replace(/\|/g, "\\|").replace(/\r?\n/g, " ").trim();
}
function severityBadge(severity) {
  if (severity === "high") {
    return "\u{1F534} High";
  }
  if (severity === "medium") {
    return "\u{1F7E0} Medium";
  }
  return "\u{1F7E1} Low";
}
function renderMarkdownReport(report) {
  const lines = [STICKY_COMMENT_MARKER];
  const highFindings = report.bloat?.findings.filter((f) => f.severity === "high").length ?? 0;
  const totalFindings = report.bloat?.findings.length ?? 0;
  const failedTests = report.tests?.failedTests ?? 0;
  let statusBadge = "\u2705 Healthy";
  if (report.budget.exceeded) {
    statusBadge = "\u{1F6A8} Budget Gate Exceeded";
  } else if (failedTests > 0) {
    statusBadge = "\u274C Test Failures Detected";
  } else if (highFindings > 0 || (report.tests?.slowTestsCount ?? 0) > 0) {
    statusBadge = "\u26A0\uFE0F Bloat / Slowness Warnings";
  }
  lines.push(`## \u{1F6E1}\uFE0F CI Bloat Guard \u2014 ${statusBadge}`);
  lines.push("");
  if (report.budget.exceeded) {
    lines.push("> [!CAUTION]");
    lines.push("> **Budget gate exceeded:**");
    for (const v of report.budget.violations) {
      lines.push(`> - ${v.message}`);
    }
    lines.push("");
  }
  if (failedTests > 0) {
    lines.push("> [!WARNING]");
    lines.push(
      `> **${failedTests} test(s) failed** in the parsed test report(s). Fix failing tests before evaluating CI speedups.`
    );
    lines.push("");
  }
  const kpiRows = [];
  if (report.ci.currentRun && report.ci.currentRun.jobs.length > 0) {
    const run = report.ci.currentRun;
    const base = report.ci.baseline;
    const baseLabel = base?.source === "recent-prs" ? "recent PRs avg" : base ? `\`${base.baseBranch}\` avg` : "";
    const computeDeltaText = base ? `${formatSignedDelta(base.durationDeltaSec, "s")} (${formatSignedDelta(base.durationDeltaPct, "%")}) vs ${baseLabel} (${formatDurationSec(base.avgDurationSec)}, n=${base.sampleCount})` : "Sum across completed jobs (no baseline yet)";
    const wallClockDeltaText = base ? `${formatSignedDelta(base.wallClockDeltaSec, "s")} vs ${baseLabel} (${formatDurationSec(base.avgWallClockSec)})` : "Earliest start to latest completion";
    const billedDeltaText = base ? `${formatSignedDelta(base.billedMinutesDelta, " min")} vs avg (${base.avgBilledMinutes} min)` : "Rounded up per job";
    const costDeltaText = base ? `${formatUsd(base.costDeltaUsd, true)} vs avg (${formatUsd(base.avgCostUsd)})` : "Standard runner estimate";
    kpiRows.push(
      `| **Total Job Compute** | \`${formatDurationSec(run.totalDurationSec)}\` | ${computeDeltaText} |`
    );
    kpiRows.push(
      `| **Wall-Clock Duration** | \`${formatDurationSec(run.wallClockDurationSec)}\` | ${wallClockDeltaText} |`
    );
    kpiRows.push(
      `| **Billable Minutes** | \`${run.totalBilledMinutes} min\` | ${billedDeltaText} |`
    );
    kpiRows.push(
      `| **Est. Compute Cost** | \`${formatUsd(run.totalEstimatedCostUsd)}\` | ${costDeltaText} |`
    );
  }
  if (report.tests) {
    kpiRows.push(
      `| **Test Suite** | \`${report.tests.totalTests} tests\` (${formatDurationMs(report.tests.totalDurationMs)}) | ${report.tests.slowTestsCount} slow (>= ${formatDurationMs(report.tests.slowTestThresholdMs)}), ${report.tests.failedTests} failed |`
    );
  }
  if (report.bloat) {
    const ratioStr = report.bloat.testToSourceRatio !== null ? `test/src ratio: ${report.bloat.testToSourceRatio}x` : `${report.bloat.addedTestLines} test lines added`;
    kpiRows.push(
      `| **AI Test Bloat Scan** | \`${totalFindings} findings\` (${highFindings} high) | ${report.bloat.testFilesChanged} test file(s) changed, ${ratioStr} |`
    );
  }
  if (kpiRows.length > 0) {
    lines.push("| Metric | Current PR | Delta / Context |");
    lines.push("| :--- | :--- | :--- |");
    lines.push(...kpiRows);
    lines.push("");
  }
  if (report.ci.notes.length > 0) {
    for (const note of report.ci.notes) {
      lines.push(`> \u2139\uFE0F ${note}`);
    }
    lines.push("");
  }
  if (report.ci.currentRun && report.ci.currentRun.jobs.length > 0) {
    lines.push("<details>");
    lines.push(
      `<summary><strong>Job Breakdown (${report.ci.currentRun.jobs.length} completed job${report.ci.currentRun.jobs.length === 1 ? "" : "s"} in "${escapeCell(report.ci.currentRun.workflowName)}")</strong></summary>`
    );
    lines.push("");
    lines.push("| Job | Runner | Duration | Billed Min | Est. Cost |");
    lines.push("| :--- | :--- | ---: | ---: | ---: |");
    for (const job of report.ci.currentRun.jobs) {
      lines.push(
        `| ${escapeCell(job.name)} | \`${escapeCell(job.runnerLabel)}\` | ${formatDurationSec(job.durationSec)} | ${job.billedMinutes} | ${formatUsd(job.estimatedCostUsd)} |`
      );
    }
    lines.push("");
    lines.push("</details>");
    lines.push("");
  }
  if (report.tests && report.tests.slowestTests.length > 0) {
    lines.push(
      `### \u{1F422} Slowest Tests (Top ${report.tests.slowestTests.length} from ${report.tests.filesParsed.length} report file${report.tests.filesParsed.length === 1 ? "" : "s"})`
    );
    lines.push("");
    lines.push("| Test | Suite | Duration | Status |");
    lines.push("| :--- | :--- | ---: | :--- |");
    for (const tc of report.tests.slowestTests) {
      const slowFlag = tc.durationMs >= report.tests.slowTestThresholdMs ? " \u{1F422}" : "";
      const statusIcon = tc.status === "failed" ? "\u274C failed" : tc.status === "skipped" ? "\u23ED\uFE0F skipped" : "\u2705 passed";
      lines.push(
        `| \`${escapeCell(tc.name)}\`${slowFlag} | ${escapeCell(tc.suite)} | ${formatDurationMs(tc.durationMs)} | ${statusIcon} |`
      );
    }
    lines.push("");
  }
  if (report.bloat) {
    if (report.bloat.findings.length > 0) {
      lines.push("### \u{1F50D} Test Bloat & Anti-Pattern Findings");
      lines.push("");
      lines.push("| Severity | Rule | Location | Details & Recommendation |");
      lines.push("| :--- | :--- | :--- | :--- |");
      for (const f of report.bloat.findings) {
        const loc = f.line ? `\`${escapeCell(f.file)}:${f.line}\`` : `\`${escapeCell(f.file)}\``;
        lines.push(
          `| ${severityBadge(f.severity)} | \`${f.ruleId}\` | ${loc} | ${escapeCell(f.message)} *Fix:* ${escapeCell(f.suggestion)} |`
        );
      }
      lines.push("");
    } else {
      lines.push("### \u{1F50D} Test Bloat & Anti-Pattern Findings");
      lines.push("");
      lines.push(
        `No test bloat anti-patterns detected across ${report.bloat.filesScanned} changed file(s).`
      );
      lines.push("");
    }
  }
  lines.push(
    `<sub>Generated by <strong>ci-bloat-guard</strong> \u2022 Rates are estimated from GitHub standard runner tiers (public repos have free standard minutes).</sub>`
  );
  return lines.join("\n");
}

// src/cli.ts
var MAX_TEXT_READ_BYTES = 2 * 1024 * 1024;
function getArgValue(args, flag) {
  const idx = args.indexOf(flag);
  if (idx >= 0 && idx + 1 < args.length) {
    return args[idx + 1];
  }
  return void 0;
}
function hasFlag(args, flag) {
  return args.includes(flag);
}
function printHelp(stdout) {
  stdout(`ci-bloat-guard (local CLI)

Usage:
  ci-bloat-guard [options]

Options:
  --base <ref>                 Git base ref to diff against (default: HEAD)
  --reports <paths>            Comma-separated JUnit XML or Jest/Vitest JSON report paths/globs
  --slow-ms <ms>               Slow test threshold in ms (default: 2000)
  --max-fixture-kb <kb>        Fixture/snapshot size warning limit in KB (default: 100)
  --max-bloat-findings <n>     Exit code 1 if high-severity findings exceed <n> (default: -1, disabled)
  --json                       Print JSON report instead of Markdown
  --help                       Show this help message
`);
}
function collectUntrackedDiffFiles(cwd) {
  let rawList = "";
  try {
    rawList = (0, import_node_child_process.execFileSync)("git", ["ls-files", "--others", "--exclude-standard"], {
      cwd,
      encoding: "utf8",
      maxBuffer: 10 * 1024 * 1024,
      stdio: ["ignore", "pipe", "pipe"]
    });
  } catch {
    return [];
  }
  const untrackedPaths = rawList.split(/\r?\n/).map((p) => p.trim()).filter(Boolean);
  const files = [];
  for (const relPath of untrackedPaths) {
    const absPath = (0, import_node_path3.resolve)(cwd, relPath);
    if (!(0, import_node_fs3.existsSync)(absPath)) {
      continue;
    }
    const stats = (0, import_node_fs3.statSync)(absPath);
    if (!stats.isFile()) {
      continue;
    }
    const isFixture = isFixtureOrSnapshotFile(relPath);
    const isTest = !isFixture && isTestFile(relPath);
    const isSource = !isFixture && !isTest && isSourceCodeFile(relPath);
    let patch;
    let additions = 0;
    if ((isTest || isSource) && stats.size <= MAX_TEXT_READ_BYTES) {
      const content = (0, import_node_fs3.readFileSync)(absPath, "utf8");
      if (!content.includes("\0")) {
        const normalized = content.endsWith("\r\n") ? content.slice(0, -2) : content.endsWith("\n") ? content.slice(0, -1) : content;
        const lines = normalized.length === 0 ? [] : normalized.split(/\r?\n/);
        additions = lines.length;
        if (isTest && lines.length > 0) {
          patch = `@@ -0,0 +1,${lines.length} @@
${lines.map((l) => `+${l}`).join("\n")}`;
        }
      }
    }
    files.push({
      filename: relPath,
      status: "added",
      additions,
      deletions: 0,
      patch,
      sizeBytes: stats.size
    });
  }
  return files;
}
function runCli(argv = process.argv.slice(2), cwd = process.cwd()) {
  let capturedOutput = "";
  const capture = (msg) => {
    capturedOutput += capturedOutput ? `
${msg}` : msg;
  };
  if (hasFlag(argv, "--help") || hasFlag(argv, "-h")) {
    printHelp(capture);
    return { exitCode: 0, output: capturedOutput };
  }
  const baseRef = getArgValue(argv, "--base") ?? "HEAD";
  const reportsArg = getArgValue(argv, "--reports") ?? "";
  const slowMs = Number(getArgValue(argv, "--slow-ms") ?? "2000");
  const maxFixtureKb = Number(getArgValue(argv, "--max-fixture-kb") ?? "100");
  const maxBloatFindings = Number(getArgValue(argv, "--max-bloat-findings") ?? "-1");
  const asJson = hasFlag(argv, "--json");
  let rawDiff = "";
  let diffNote = `Local CLI mode: scanned git diff against \`${baseRef}\` plus untracked files.`;
  try {
    rawDiff = (0, import_node_child_process.execFileSync)("git", ["diff", "--unified=3", baseRef], {
      cwd,
      encoding: "utf8",
      maxBuffer: 25 * 1024 * 1024,
      stdio: ["ignore", "pipe", "pipe"]
    });
  } catch {
    diffNote = `Local CLI mode: skipped git diff (ref \`${baseRef}\` not found yet); scanned untracked files.`;
  }
  const trackedFiles = parseRawUnifiedDiff(rawDiff);
  const trackedSet = new Set(trackedFiles.map((f) => f.filename));
  const untrackedFiles = collectUntrackedDiffFiles(cwd).filter(
    (f) => !trackedSet.has(f.filename)
  );
  const diffFiles = [...trackedFiles, ...untrackedFiles];
  const bloat = scanPullRequestDiff(diffFiles, {
    maxFixtureKb: Number.isFinite(maxFixtureKb) ? maxFixtureKb : 100,
    maxTestToSrcRatio: 5,
    minTestLinesForRatio: 150,
    cwd
  });
  const reportPatterns = splitReportPaths(reportsArg);
  const tests = reportPatterns.length > 0 ? parseTestReports({
    patterns: reportPatterns,
    slowTestThresholdMs: Number.isFinite(slowMs) ? slowMs : 2e3,
    topSlowTests: 10,
    cwd
  }) : null;
  const notes = [diffNote];
  if (reportPatterns.length > 0 && !tests) {
    notes.push(
      `Configured \`--reports\` (${reportPatterns.join(", ")}) matched 0 readable test report files.`
    );
  }
  const ci = {
    currentRun: null,
    baseline: null,
    notes
  };
  const budget = evaluateBudgetGates(ci, bloat, {
    maxDurationIncreasePct: 0,
    maxCostUsd: 0,
    maxBloatFindings: Number.isFinite(maxBloatFindings) ? maxBloatFindings : -1
  });
  const report = {
    ci,
    tests,
    bloat,
    budget,
    generatedAtIso: (/* @__PURE__ */ new Date()).toISOString()
  };
  if (asJson) {
    capture(JSON.stringify(report, null, 2));
  } else {
    capture(renderMarkdownReport(report));
  }
  return {
    exitCode: budget.exceeded ? 1 : 0,
    output: capturedOutput,
    report
  };
}
if (require.main === module) {
  const result = runCli(process.argv.slice(2), process.cwd());
  if (result.output) {
    console.log(result.output);
  }
  if (result.exitCode !== 0) {
    process.exitCode = result.exitCode;
  }
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  collectUntrackedDiffFiles,
  runCli
});
