// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title SentinelRenderer
/// @notice Draws every Zaront Sentinel as a 32x32 pixel armored robot face,
///         fully onchain, and builds its ERC-721 metadata JSON.
///         Rect geometry is packed as bytes (x, y, w, h, colorRole) and
///         decoded at render time to keep bytecode small.
///         Color roles: 0 bg, 1 wall, 2 armor base, 3 armor light,
///         4 armor dark, 5 trim, 6 visor glow, 7 glow dim, 8 core,
///         9 outline, 10 face plate, 11 visor band, 12 white,
///         13 neck/vent, 14 visor top, 15 halo gold.
contract SentinelRenderer {
    bytes private constant BASE1 = hex"000020200007000120010f000120011700012001000a2001010015200101";
    bytes private constant BASE2 = hex"0519160104041a180102031b1a0102021c1c0402021b060504181b060504021b060105181b060105031d040103191d0401030b1a0a01030a1b0c01020a1c0c04040f1a0201080e1b0401080f1c0201080f1b01010c0d1706020d050c020504190c020504050c020105190c020105050e0101081a0e0101080c030801090a040c010909050e01090806100109070712010907081201090709120109070a120109070b120109070c120109070d120109070e120109070f12010907101201090711120109081210010909130e01090a140c01090c150801090d160601090d030601020b040a01020a050c010209060e0102080710010208081001020809100102080a100102080b100102080c100102080d100102080e100102080f1001020810100102081110010209120e01020a130c01020b140a01020d150601020e160401020807020b031607020b040c040601030a0504010314060301040a06010404150601040408080101051708010105081101010517110101050a080c0d0a0a080c010409090e0203090a0e01020f090202050f09020106090b0e040b090b0e010e0e0e0402030f0e0203050b120a01040c12080102080f030502150f030502080f030103150f030103091102010d151102010d091202010d151202010d0c1308020b0d130102030f13010203111301020313130102030d15060105";
    bytes private constant HIGH = hex"070901080518090108050a060c010508140201051614020105";
    // 9 ranks x (base, light, dark, trim) as packed RGB
    bytes private constant PAL = hex"4a4f577d8590262a309aa3ad3d465464748b1c222c94a3b87c5a36b08a523e2c18d9a45b6f6134a3904f38301ad4af378b93a1c7cedb454b57e5e7eb6e3436a14a4d35181ae0b15c4c3a6e7b63a8241a38d4af37a88f5fe6cf9a57482cfff2cc26272f4a4d59050507f5c542";
    // 6 visor/core colors x (glow, dim) as packed RGB
    bytes private constant GLOW = hex"ffc94d6e5216ff9f1c6e421067e8f91e4a52f871715c2626c084fc46285ef8fafc5a6068";

    function rankOf(uint256 tokenId) public pure returns (uint8) {
        if (tokenId <= 2250) return 0;
        if (tokenId <= 3900) return 1;
        if (tokenId <= 5100) return 2;
        if (tokenId <= 5850) return 3;
        if (tokenId <= 6300) return 4;
        if (tokenId <= 6525) return 5;
        if (tokenId <= 6621) return 6;
        if (tokenId <= 6657) return 7;
        return 8;
    }

    function tokenURI(uint256 tokenId) external pure returns (string memory) {
        uint8 r = rankOf(tokenId);
        uint32 h = _hash32(tokenId);
        string[9] memory ranks = ["Sentry","Watcher","Guard","Warden","Keeper","Captain","Marshal","Praetor","Archon"];
        string[9] memory armors = ["Iron","Graphite","Bronze","Brass","Silver","Crimson Steel","Royal Violet","White Gold","Obsidian Gold"];
        string[6] memory glowNames = ["Gold","Amber","Cyan","Crimson","Violet","White"];
        string[6] memory crests = ["Fin","Horns","Crown","Halo","Wings","Plates"];
        uint256 trials = r <= 1 ? 1 : r <= 3 ? 2 : r <= 6 ? 3 : 4;
        string memory json = string.concat(
            '{"name":"Zaront Sentinel #', _u(tokenId),
            '","description":"', _oath((h >> 9) % 16), " Rank: ", ranks[r],
            '. Woken by solving its sealed trials on Ethereum.",',
            '"image":"data:image/svg+xml;base64,', _b64(bytes(_svg(tokenId, r, h))), '",',
            '"attributes":[',
            '{"trait_type":"Rank","value":"', ranks[r], '"},',
            '{"trait_type":"Armor","value":"', armors[r], '"},',
            '{"trait_type":"Visor","value":"', glowNames[r == 8 ? 0 : h % 6], '"},',
            '{"trait_type":"Core","value":"', glowNames[r >= 7 ? 0 : (h >> 3) % 6], '"},',
            '{"trait_type":"Crest","value":"', crests[r == 8 ? 3 : (h >> 6) % 6], '"},',
            '{"trait_type":"Trials","value":', _u(trials), "}]}"

        );
        return string.concat("data:application/json;base64,", _b64(bytes(json)));
    }

    function _svg(uint256 tokenId, uint8 r, uint32 h) internal pure returns (string memory s) {
        string[16] memory c;
        c[0] = "#0a0c10"; c[1] = "#11141b";
        c[2] = _rgb(PAL, uint256(r) * 12);
        c[3] = _rgb(PAL, uint256(r) * 12 + 3);
        c[4] = _rgb(PAL, uint256(r) * 12 + 6);
        c[5] = _rgb(PAL, uint256(r) * 12 + 9);
        uint256 vi = r == 8 ? 0 : h % 6;
        uint256 ci = r >= 7 ? 0 : (h >> 3) % 6;
        c[6] = _rgb(GLOW, vi * 6); c[7] = _rgb(GLOW, vi * 6 + 3);
        c[8] = _rgb(GLOW, ci * 6);
        c[9] = "#050607"; c[10] = r == 8 ? "#1e2028" : "#14171d";
        c[11] = "#04050a"; c[12] = "#ffffff"; c[13] = "#101216";
        c[14] = "#1d212b"; c[15] = "#8a6d1f";

        s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="512" height="512" shape-rendering="crispEdges">';
        s = string.concat(s, _rects(BASE1, c),
            '<circle cx="16" cy="15" r="13" fill="none" stroke="#2b2413" stroke-width="1"/>',
            _rects(_crest(r == 8 ? 3 : (h >> 6) % 6), c),
            _rects(BASE2, c),
            _rects(_eyes(r == 8 ? 3 : (h >> 12) % 4), c));
        if (r >= 7) s = string.concat(s, _rects(HIGH, c));
        uint256 pips = uint256(r) + 1;
        for (uint256 i = 0; i < pips; i++) {
            s = string.concat(s, '<rect x="', _u(16 - pips + i * 2), '" y="30" width="1" height="1" fill="', c[5], '"/>');
        }
        s = string.concat(s, "</svg>");
        tokenId; // silence unused (traits derive from h)
    }

    function _crest(uint256 i) internal pure returns (bytes memory) {
        if (i == 0) return hex"0f000201050e010401050e020401030d030601040f01020207";
        if (i == 1) return hex"04010202051a01020205050302020319030202030605020202180502020207070103041807010304";
        if (i == 2) return hex"08020103050c02010305130201030517020103050f010204050f000201060804100104";
        if (i == 3) return hex"0c000801050a0102020514010202050c0308010f0f00020106";
        if (i == 4) return hex"01050301031c0503010302060402021a060402020308040104190804010403090301041a0903010401050101051e05010105";
        return hex"0d020601040e010401030f000201050b030201021303020102";
    }

    function _eyes(uint256 i) internal pure returns (bytes memory) {
        if (i == 0) return hex"0b0c040106110c0401060b0d040107110d040107";
        if (i == 1) return hex"0c0c020206120c0202060c0c01010c130c01010c0b0d010107140d0101070e0d010107110d010107";
        if (i == 2) return hex"0b0d020106130d0201060d0c020106110c0201060b0e040107110e040107";
        return hex"0b0c040106110c0401060c0d020106120d0201060f0c0202060f0c02010c";
    }

    function _rects(bytes memory data, string[16] memory c) internal pure returns (string memory s) {
        for (uint256 i = 0; i < data.length; i += 5) {
            s = string.concat(s,
                '<rect x="', _u(uint8(data[i])), '" y="', _u(uint8(data[i + 1])),
                '" width="', _u(uint8(data[i + 2])), '" height="', _u(uint8(data[i + 3])),
                '" fill="', c[uint8(data[i + 4])], '"/>');
        }
    }

    function _rgb(bytes memory packed, uint256 off) internal pure returns (string memory) {
        bytes memory hexd = "0123456789abcdef";
        bytes memory out = new bytes(7);
        out[0] = "#";
        for (uint256 i = 0; i < 3; i++) {
            uint8 v = uint8(packed[off + i]);
            out[1 + i * 2] = hexd[v >> 4];
            out[2 + i * 2] = hexd[v & 15];
        }
        return string(out);
    }

    function _hash32(uint256 n) internal pure returns (uint32 x) {
        unchecked {
            x = uint32(n * 2654435761);
            x ^= x >> 13;
            x = uint32(uint256(x) * 1274126177);
            x ^= x >> 16;
        }
    }

    function _oath(uint256 i) internal pure returns (string memory) {
        string[16] memory o = [
            "I stood in the dark so the vault would not.",
            "No key was given. The answer was the key.",
            "6,666 seals. One voice woke me.",
            "I do not sleep. I wait.",
            "The trial was the oath. The oath is kept.",
            "Gold is earned in the dark, or not at all.",
            "Zaront sealed me. A solver set me standing.",
            "I guard what the answer proved.",
            "Silence first. Then the visor lights.",
            "Every sentinel wakes exactly once.",
            "The wall remembers every wake.",
            "I was not bought. I was solved.",
            "Stand watch. Ask nothing. Yield less.",
            "The seal broke. The guard remained.",
            "What reasoning opens, loyalty keeps.",
            "First the trial. Then forever."
        ];
        return o[i];
    }

    function _u(uint256 v) internal pure returns (string memory) {
        if (v == 0) return "0";
        uint256 t = v; uint256 digits;
        while (t > 0) { digits++; t /= 10; }
        bytes memory b = new bytes(digits);
        while (v > 0) { b[--digits] = bytes1(uint8(48 + v % 10)); v /= 10; }
        return string(b);
    }

    function _b64(bytes memory data) internal pure returns (string memory) {
        bytes memory table = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        uint256 len = data.length;
        if (len == 0) return "";
        bytes memory out = new bytes(4 * ((len + 2) / 3));
        uint256 i; uint256 j;
        while (i + 3 <= len) {
            uint256 v = (uint256(uint8(data[i])) << 16) | (uint256(uint8(data[i + 1])) << 8) | uint8(data[i + 2]);
            out[j++] = table[v >> 18]; out[j++] = table[(v >> 12) & 63];
            out[j++] = table[(v >> 6) & 63]; out[j++] = table[v & 63];
            i += 3;
        }
        if (len - i == 1) {
            uint256 v = uint256(uint8(data[i])) << 16;
            out[j++] = table[v >> 18]; out[j++] = table[(v >> 12) & 63];
            out[j++] = "="; out[j++] = "=";
        } else if (len - i == 2) {
            uint256 v = (uint256(uint8(data[i])) << 16) | (uint256(uint8(data[i + 1])) << 8);
            out[j++] = table[v >> 18]; out[j++] = table[(v >> 12) & 63];
            out[j++] = table[(v >> 6) & 63]; out[j++] = "=";
        }
        return string(out);
    }
}
