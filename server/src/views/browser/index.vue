<template>
  <div class="wb">
    <aside class="wb-side">
      <div class="wb-side-scroll">
        <div class="wb-all" :class="{ active: !listQuery.group }" @click="selectGroup('')">
          <i class="el-icon-files" /> 全部环境
          <span class="wb-count">{{ allList.length }}</span>
        </div>
        <div class="wb-side-title">
          环境分组
          <i class="el-icon-plus" title="管理分组" @click="$router.push('/group')" />
        </div>
        <div
          v-for="g in sideGroups"
          :key="g.id"
          class="wb-group"
          :class="{ active: listQuery.group === g.name }"
          :title="'点击筛选分组，点击右侧播放按钮启动整组'"
          @dblclick="launchGroup(g.name)"
          @click="selectGroup(g.name)"
        >
          <span class="wb-dot" />
          <span class="wb-gname">{{ g.name }}</span>
          <i class="el-icon-video-play wb-group-play" title="启动整组" @click.stop="launchGroup(g.name)" />
          <span class="wb-count">{{ groupCount(g.name) }}</span>
        </div>
        <div class="wb-side-tip">点击分组筛选环境；悬停右侧 ▶ 可一键启动整组</div>

        <div class="wb-side-title">快捷模块 <span class="wb-custom" @click="openModuleDialog">自定义</span></div>
        <div class="wb-quick-card">
          <div class="wb-quick-head">快捷操作台</div>
          <div class="wb-quick-grid">
            <button v-if="enabledModules.includes('sync')" @click="openSyncDialog"><i class="el-icon-menu blue" />同步器</button>
            <button v-if="enabledModules.includes('speed')" @click="testAllProxies"><i class="el-icon-lightning green" />全测速</button>
            <button v-if="enabledModules.includes('batch')" @click="dialogVisible = true"><i class="el-icon-circle-plus-outline" />批创建</button>
            <button v-if="enabledModules.includes('close')" @click="closeAllEnvs"><i class="el-icon-switch-button red" />全关闭</button>
          </div>
          <div v-if="enabledModules.length === 0" class="wb-empty-small">未启用快捷模块，点击「自定义」添加</div>
        </div>
        <div class="wb-quick-card recent">
          <div class="wb-quick-head"><i class="el-icon-time" /> 最近启动</div>
          <div v-if="recentEnvs.length === 0" class="wb-empty-small">暂无启动记录</div>
          <div
            v-for="r in recentEnvs"
            :key="r.id"
            class="wb-recent-row"
            @click="launchRecent(r)"
          >
            <span class="wb-dot" />
            <span class="wb-gname">{{ r.name }}</span>
            <span class="wb-count">启动</span>
          </div>
        </div>
        <div class="wb-add-module" @click="openModuleDialog">+ 添加 / 管理模块</div>
      </div>
      <div class="wb-side-bottom">
        <div class="wb-sync-env">云同步环境 <b>0/{{ allList.length }}</b></div>
        <div class="wb-kernel">Chromium <span class="wb-ready">已就绪</span></div>
        <div class="wb-side-links">
          <span @click="showDisclaimer">免责声明</span> | <span @click="onExport">高级导出</span>
        </div>
      </div>
    </aside>

    <section class="wb-main">
      <div class="wb-stats">
        <div class="wb-stat">
          <div class="wb-stat-top"><span class="wb-green-dot" />正在运行 <button class="wb-mini-btn" @click="closeAllEnvs">全停</button></div>
          <div class="wb-stat-val">{{ runningCount }} <span>个窗口</span></div>
        </div>
        <div class="wb-stat">
          <div class="wb-stat-top"><i class="el-icon-lightning wb-green" />代理健康度 <button class="wb-mini-btn" :loading="testingProxies" @click="testAllProxies">测速</button></div>
          <div class="wb-stat-val">{{ proxyHealth.pct }}% <span class="wb-health">{{ proxyHealth.text }}</span></div>
        </div>
        <div class="wb-stat">
          <div class="wb-stat-top"><i class="el-icon-cloudy wb-blue" />云端加密同步 <span class="wb-stat-link" @click="$router.push('/backup')">备份与恢复</span></div>
          <div class="wb-stat-val">{{ allList.length }} <span>个环境可备份</span></div>
        </div>
        <div class="wb-stat">
          <div class="wb-stat-top"><i class="el-icon-star-on wb-gold" />常用收藏</div>
          <div class="wb-stat-val">{{ favoriteCount }} <span>个高频环境</span></div>
        </div>
      </div>

    <div class="filter-container">
      <div>
        <el-button
          class="filter-item"
          type="primary"
          icon="el-icon-circle-plus"
          @click="handleCreate"
        >
          {{ $t('browser.add') }}
        </el-button>
        <el-dropdown class="filter-item">
          <el-button type="primary">
            {{ $t('browser.batchActions') }}
            <i class="el-icon-arrow-down el-icon--right" />
          </el-button>
          <el-dropdown-menu slot="dropdown">
            <el-dropdown-item @click.native="handleBatchStart">
              {{ $t('browser.batchStart') }}
            </el-dropdown-item>
            <el-dropdown-item @click.native="handleBatchStop">
              批量停止所选
            </el-dropdown-item>
            <el-dropdown-item @click.native="() => (dialogVisible = true)">
              {{ $t('browser.batchCreate') }}
            </el-dropdown-item>
            <el-dropdown-item @click.native="handleBatchClone">
              克隆所选环境
            </el-dropdown-item>
            <el-dropdown-item @click.native="handleBatchSetProxy">
              批量设置代理
            </el-dropdown-item>
            <el-dropdown-item @click.native="handleBatchSetNote">
              批量修改备注
            </el-dropdown-item>
            <el-dropdown-item @click.native="handleBatchDelete">
              {{ $t('browser.batchDelete') }}
            </el-dropdown-item>
            <el-dropdown-item @click.native="handleBatchSetGroup">
              {{ $t('browser.batchGroup') }}
            </el-dropdown-item>
            <el-dropdown-item divided @click.native="handleGridStart">
              开启同步器（宫格排列窗口）
            </el-dropdown-item>
          </el-dropdown-menu>
        </el-dropdown>
        <el-button
          class="filter-item"
          icon="el-icon-menu"
          :loading="gridLoading"
          @click="handleGridStart"
        >
          同步器
        </el-button>
      </div>
      <div style="display: flex; align-items: center; flex-wrap: wrap; gap: 8px">
        <el-button class="filter-item" icon="el-icon-refresh" @click="handleRefresh">刷新</el-button>
        <el-select
          v-model="listQuery.group"
          filterable
          clearable
          :placeholder="'按分组筛选'"
          style="width: 140px"
          @change="handleFilter"
        >
          <el-option v-for="item in GroupList" :key="item.id" :value="item.name" />
        </el-select>
        <el-input
          v-model="listQuery.title"
          :placeholder="'搜索名称/分组/备注'"
          style="width: 210px"
          class="filter-item search-input"
          clearable
          @keyup.enter.native="handleFilter"
        />
        <el-button v-waves class="filter-item" @click="handleFilter">
          {{ $t('browser.search') }}
        </el-button>
        <el-upload
          action=""
          accept=".json"
          :auto-upload="false"
          :show-file-list="false"
          :on-change="onImport"
        >
          <el-button class="filter-item">{{ $t('browser.import.import') }}</el-button>
        </el-upload>
        <el-button class="filter-item" @click="openExportDialog">
          {{ $t('browser.import.export') }}
        </el-button>
        <el-button class="filter-item vb-soft-btn" @click="showSettingsDialog">IP查询API设置</el-button>
        <el-button-group class="view-toggle">
          <el-button
            size="mini"
            :type="viewMode === 'list' ? 'primary' : ''"
            icon="el-icon-s-unfold"
            title="列表视图"
            @click="viewMode = 'list'"
          />
          <el-button
            size="mini"
            :type="viewMode === 'grid' ? 'primary' : ''"
            icon="el-icon-menu"
            title="宫格视图"
            @click="viewMode = 'grid'"
          />
        </el-button-group>

        <el-popover placement="bottom-end" width="196" trigger="click">
          <div class="col-setting-title">显示列</div>
          <div class="col-setting-list">
            <el-checkbox v-model="envCols.id" @change="saveEnvCols">序号</el-checkbox>
            <el-checkbox v-model="envCols.group" @change="saveEnvCols">分组</el-checkbox>
            <el-checkbox v-model="envCols.proxy" @change="saveEnvCols">代理</el-checkbox>
            <el-checkbox v-model="envCols.os" @change="saveEnvCols">操作系统</el-checkbox>
            <el-checkbox v-model="envCols.note" @change="saveEnvCols" :disabled="compact">备注</el-checkbox>
            <el-checkbox v-model="envCols.created" @change="saveEnvCols" :disabled="compact">创建时间</el-checkbox>
          </div>
          <el-button slot="reference" size="mini" icon="el-icon-setting" title="列表列设置" />
        </el-popover>
      </div>
    </div>

    <div v-if="viewMode === 'grid'" class="env-grid">
      <div v-for="row in list" :key="row.id" class="env-card">
        <div class="env-card-top">
          <span class="env-card-name">{{ row.name }}</span>
          <span class="vb-group-tag">{{ row.group }}</span>
        </div>
        <div class="env-card-meta">
          <span>ID {{ row.id }}</span>
          <span v-if="row.proxy && row.proxy.mode === 2">{{ row.proxy.protocol }} {{ row.proxy.host }}:{{ row.proxy.port }}</span>
          <span v-else-if="row.proxy && row.proxy.mode === 1">不使用代理</span>
          <span v-else>系统代理</span>
        </div>
        <div class="env-card-actions">
          <el-button
            v-if="row.isRunning"
            size="mini"
            type="danger"
            plain
            :loading="row.runLoading"
            @click="handleClose(row)"
          >关闭</el-button>
          <el-button
            v-else
            size="mini"
            type="primary"
            :loading="row.runLoading"
            @click="handleLaunch(row)"
          >启动</el-button>
          <el-button size="mini" @click="handleUpdate(row)">编辑</el-button>
          <el-button size="mini" type="danger" @click="handleDelete(row)">删除</el-button>
        </div>
      </div>
      <div v-if="list.length === 0" class="env-grid-empty">当前筛选条件下没有环境</div>
    </div>

    <el-table
      v-if="viewMode === 'list'"
      :key="tableKey"
      v-loading="listLoading"
      :data="list"
      border
      fit
      highlight-current-row
      style="width: 100%"
      :default-sort="envSort"
      @sort-change="onEnvSortChange"
      @selection-change="handleSelectionChange"
    >
      <el-table-column type="selection" width="60" align="center" />
      <el-table-column v-if="envCols.id" :label="'序号'" prop="id" sortable align="center" width="80">
        <template slot-scope="{ row }">
          <span>{{ row.id }}</span>
        </template>
      </el-table-column>
      <el-table-column :label="$t('browser.name')" min-width="140px">
        <template slot-scope="{ row }">
          <span>{{ row.name }}</span>
        </template>
      </el-table-column>
      <el-table-column v-if="envCols.group" :label="$t('group.group')" min-width="110px">
        <template slot-scope="{ row }">
          <el-tooltip class="item" effect="dark" content="点击编辑分组" placement="top">
            <span class="vb-group-tag" @click="handleEditGroup(row)">
              {{ row.group }}
            </span>
          </el-tooltip>
        </template>
      </el-table-column>
      <el-table-column v-if="envCols.proxy" label="代理" width="240px" show-overflow-tooltip>
        <template slot-scope="{ row }">
          <span>
            <template v-if="row.proxy.mode === 0">默认</template>
            <template v-else-if="row.proxy.mode === 1">不使用代理</template>
            <template v-else>
              {{ row.proxy.protocol }}
              {{
                row.proxy.host && row.proxy.port ? ' ' + row.proxy.host + ':' + row.proxy.port : ''
              }}
            </template>
          </span>
        </template>
      </el-table-column>
      <el-table-column v-if="envCols.os" label="操作系统" width="96" align="center">
        <template slot-scope="{ row }">
          <span class="vb-os-tag">{{ row.os || 'Win 11' }}</span>
        </template>
      </el-table-column>
      <el-table-column v-if="envCols.note && !compact" label="备注" min-width="110px" show-overflow-tooltip>
        <template slot-scope="{ row }">
          <span class="vb-note">{{ row.note || row.remark || '' }}</span>
        </template>
      </el-table-column>
      <el-table-column
        v-if="envCols.created && !compact"
        :label="'创建时间'"
        sortable
        prop="timestamp"
        width="170px"
        align="center"
      >
        <template slot-scope="{ row }">
          <span>{{ row.timestamp | parseTime('{y}-{m}-{d} {h}:{i}') }}</span>
          <span v-if="row.lastLaunch" class="vb-date-sub">{{ row.lastLaunch | parseTime('{y}-{m}-{d} {h}:{i}') }}</span>
        </template>
      </el-table-column>

      <el-table-column :label="$t('browser.launch')" class-name="status-col" width="108" fixed="right">
        <template slot-scope="{ row }">
          <el-button
            v-if="row.isRunning"
            type="danger"
            plain
            icon="el-icon-switch-button"
            :loading="row.runLoading"
            @click="handleClose(row)"
          >
            {{ $t('browser.close') }}
          </el-button>
          <el-button
            v-else
            type="primary"
            icon="el-icon-video-play"
            :loading="row.runLoading"
            @click="handleLaunch(row)"
          >
            {{ $t(row.runLoading ? 'browser.launching' : 'browser.launch') }}
          </el-button>
        </template>
      </el-table-column>
      <el-table-column
        :label="$t('browser.actions')"
        align="center"
        width="172"
        fixed="right"
        class-name="small-padding fixed-width"
      >
        <template slot-scope="{ row, $index }">
          <div class="vb-op-col">
            <el-button type="primary" plain size="mini" @click="handleUpdate(row)">
              {{ $t('browser.edit') }}
            </el-button>
            <el-button size="mini" @click="openEnvLog(row)">日志</el-button>
            <el-button
              v-if="row.status != 'deleted'"
              type="danger"
              plain
              size="mini"
              @click="handleDelete(row, $index)"
            >
              {{ $t('browser.delete') }}
            </el-button>
          </div>
        </template>
      </el-table-column>
      <el-table-column label="常用" align="center" width="70">
        <template slot-scope="{ row }">
          <el-button
            type="text"
            :icon="favorites[row.id] ? 'el-icon-star-on' : 'el-icon-star-off'"
            :style="{ color: favorites[row.id] ? '#f5a623' : '#c0c4cc', fontSize: '18px' }"
            @click="toggleFavorite(row)"
          />
        </template>
      </el-table-column>
    </el-table>

    <div class="vb-page-footer">
      <span class="vb-footer-link" @click="showDisclaimer">免责声明</span>
      <span>共 {{ list.length }} 条</span>
    </div>

    <el-drawer
      :title="$t(dialogStatus == 'create' ? 'browser.add' : 'browser.edit')"
      :visible.sync="dialogFormVisible"
      :close-on-click-modal="false"
      class="formDlg"
      size="800px"
    >
      <div class="drawer-content">
        <div class="drawer-head">
          <div class="drawer-tabs">
            <span :class="{ on: formTab === 'basic' }" @click="formTab = 'basic'">基础设置</span>
            <span :class="{ on: formTab === 'advanced' }" @click="formTab = 'advanced'">高级设置</span>
          </div>
          <div class="drawer-summary">
            {{ form.name || '未命名环境' }} · {{ form.os || 'Win 11' }} · {{ proxySummary }} · {{ form.group || $t('group.default') }}
          </div>
        </div>
        <div class="form-wrap">
          <el-form
            ref="dataForm"
            :rules="rules"
            :model="form"
            label-position="left"
            label-width="100px"
          >
            <el-timeline>
              <el-timeline-item v-show="formTab === 'basic'">
                <h3>{{ $t('browser.basic') }}</h3>
                <div>
                  <el-form-item :label="$t('browser.name')" prop="name">
                    <el-input v-model="form.name" :placeholder="$t('browser.name_placeholder')" />
                  </el-form-item>
                  <el-form-item :label="$t('browser.group')">
                    <el-select v-model="form.group" :placeholder="$t('browser.select')">
                      <el-option v-for="item in GroupList" :key="item.id" :value="item.name" />
                    </el-select>
                  </el-form-item>
                  <el-form-item :label="$t('browser.platform')">
                    <el-radio-group v-model="form.os">
                      <el-radio-button v-for="item in platforms" :key="item" :label="item" />
                    </el-radio-group>
                  </el-form-item>
                  <el-form-item :label="$t('browser.version')">
                    <el-select v-model="form.chrome_version" :placeholder="$t('browser.select')">
                      <el-option v-for="item in Versions" :key="item" :value="item" />
                    </el-select>
                  </el-form-item>
                  <el-form-item :label="$t('browser.proxy.setting')">
                    <el-radio-group v-model="form.proxy.mode">
                      <el-radio-button :label="0">{{ $t('browser.default') }}</el-radio-button>
                      <el-radio-button :label="1">{{ $t('browser.no_proxy') }}</el-radio-button>
                      <el-radio-button :label="2">{{ $t('browser.custom') }}</el-radio-button>
                    </el-radio-group>
                    <div v-if="form.proxy.mode == 2" style="margin-top: 10px">
                      <el-form-item label="从代理库选择" label-width="100px">
                        <el-select
                          placeholder="选择已保存的代理"
                          style="width: 320px"
                          @change="applySavedProxy"
                        >
                          <el-option
                            v-for="p in proxyList"
                            :key="p.id"
                            :label="p.name + ' · ' + p.protocol + ' ' + p.host + ':' + p.port"
                            :value="p.id"
                          />
                        </el-select>
                        <el-button
                          type="text"
                          style="margin-left: 8px"
                          @click="$router.push('/proxy')"
                        >
                          管理代理库
                        </el-button>
                      </el-form-item>
                      <el-form-item :label="$t('browser.proxy.protocol')" label-width="70px">
                        <el-select v-model="form.proxy.protocol" style="width: 100px">
                          <el-option value="HTTP" />
                          <el-option value="HTTPS" />
                          <el-option value="SOCKS5" />
                        </el-select>
                      </el-form-item>
                      <el-form-item
                        :label="$t('browser.proxy.host')"
                        label-width="70px"
                        prop="proxy.host"
                      >
                        <el-input v-model="form.proxy.host" style="max-width: 250px" />
                        :
                        <el-input
                          v-model="form.proxy.port"
                          style="width: 70px"
                          :placeholder="$t('browser.proxy.port')"
                        />
                        <span style="font-size: 12px; margin-left: 10px; color: rgb(141, 133, 133)">
                          可按‘主机:端口:账号:密码’或‘主机:端口’格式粘贴自动识别
                        </span>
                      </el-form-item>
                      <el-form-item :label="$t('browser.proxy.user')" label-width="70px">
                        <el-input v-model="form.proxy.user" style="max-width: 250px" />
                      </el-form-item>
                      <el-form-item :label="$t('browser.proxy.pass')" label-width="70px">
                        <el-input v-model="form.proxy.pass" style="max-width: 250px" />
                        &nbsp;
                        <el-button
                          type="primary"
                          style="margin-left: 7px"
                          :disabled2="checkProxyState.checking"
                          :loading="checkProxyState.checking"
                          @click="checkProxy"
                        >
                          检测{{ checkProxyState.checking ? '中' : '' }}
                        </el-button>
                      </el-form-item>
                      <el-form-item :label="$t('browser.proxy.API')" label-width="70px">
                        <el-input v-model="form.proxy.API" style="max-width: 250px" />
                        &nbsp;
                        <el-button type="primary" style="margin-left: 7px" @click="checkAPIProxy">
                          提取代理
                        </el-button>
                      </el-form-item>
                    </div>
                  </el-form-item>
                  <el-form-item :label="$t('browser.cookie.jsonStr')" prop="cookie.jsonStr">
                    <el-switch v-model="form.cookie.mode" :active-value="1" :inactive-value="0" />
                    <div style="display: flex; align-items: flex-start">
                      <el-input
                        v-model="form.cookie.jsonStr"
                        type="textarea"
                        rows="6"
                        :placeholder="$t('browser.cookie.placeholder')"
                        :disabled="form.cookie.mode === 0"
                      />
                      <el-button
                        type="text"
                        style="margin: -5px 0 0 5px"
                        @click="dialogCookieFormatVisible = true"
                      >
                        {{ $t('browser.cookie.format') }}
                      </el-button>
                    </div>
                  </el-form-item>
                  <el-form-item :label="$t('browser.homepage')">
                    <el-radio-group v-model="form.homepage.mode">
                      <el-radio-button :label="0">{{ $t('browser.default') }}</el-radio-button>
                      <el-radio-button :label="1">{{ $t('browser.custom') }}</el-radio-button>
                    </el-radio-group>
                    <el-input
                      v-if="form.homepage.mode === 1"
                      v-model="form.homepage.value"
                      :placeholder="$t('browser.homepage_tips')"
                      style="width: 424px; margin-left: 10px"
                    />
                  </el-form-item>
                </div>
              </el-timeline-item>
              <el-timeline-item v-show="formTab === 'advanced'">
                <h3>{{ $t('browser.advanced') }}</h3>
                <div class="adv-jump">
                  <span v-for="s in advSections" :key="s.id" @click="scrollToAdv(s.id)">{{ s.label }}</span>
                </div>
                <div>
                  <div id="adv-fp" class="adv-anchor" />
                  <el-form-item :label="$t('browser.ua')">
                    <el-radio-group v-model="form.ua.mode">
                      <el-radio-button :label="0">{{ $t('browser.default') }}</el-radio-button>
                      <el-radio-button :label="1">{{ $t('browser.custom') }}</el-radio-button>
                    </el-radio-group>
                    <div style="display: flex; align-items: flex-start; margin-top: 3px">
                      <div style="flex-grow: 1; margin-right: 10px">
                        <el-input
                          v-model="form.ua.value"
                          :disabled="form.ua.mode === 0"
                          type="textarea"
                          style="width: 100%"
                        />
                      </div>
                      <el-button
                        type="primary"
                        size="small"
                        icon="el-icon-refresh"
                        :disabled="form.ua.mode === 0"
                        @click="RandomFingerprint"
                      >
                        {{ $t('browser.random') }}
                      </el-button>
                    </div>
                  </el-form-item>
                  <el-form-item :label="$t('browser.sec_ua')">
                    <el-radio-group v-model="form['sec-ch-ua'].mode">
                      <el-radio-button :label="0">{{ $t('browser.default') }}</el-radio-button>
                      <el-radio-button :label="1">{{ $t('browser.custom') }}</el-radio-button>
                    </el-radio-group>
                    <div v-show="form['sec-ch-ua'].mode === 1" class="custom-sec-ua">
                      <div v-for="(item, i) in form['sec-ch-ua'].value" :key="i" class="item">
                        <el-form-item label="brand: " label-width="42px">
                          <el-input v-model="item.brand" />
                        </el-form-item>
                        <el-form-item label="version: " label-width="52px">
                          <el-input v-model="item.version" style="width: 60px" />
                        </el-form-item>
                        <el-button
                          type="danger"
                          icon="el-icon-minus"
                          circle
                          @click="onRemoveBrand(item.brand)"
                        />
                      </div>
                      <div class="item">
                        <el-form-item label="brand: " label-width="42px" style="visibility: hidden">
                          <el-input />
                        </el-form-item>
                        <el-form-item
                          label="version: "
                          label-width="52px"
                          style="visibility: hidden"
                        >
                          <el-input style="width: 60px" />
                        </el-form-item>
                        <el-button
                          type="success"
                          icon="el-icon-plus"
                          circle
                          @click="onAddBrand()"
                        />
                      </div>
                    </div>
                  </el-form-item>
                  <el-form-item :label="$t('browser.language')">
                    <el-switch
                      v-model="form['ua-language'].mode"
                      :active-value="2"
                      :inactive-value="1"
                    />
                    <span style="margin-left: 10px">{{ $t('browser.language_tips') }}</span>
                    <el-select
                      v-if="form['ua-language'].mode == 1"
                      v-model="form['ua-language'].language"
                      :placeholder="$t('browser.select')"
                      style="width: 100%"
                    >
                      <el-option
                        v-for="(item, i) in Languages"
                        :key="i"
                        :label="(language == 'zh' ? item.lang : item.en) + '    ' + item.code"
                        :value="item.code"
                      >
                        <span style="float: left">
                          {{ language == 'zh' ? item.lang : item.en }}
                        </span>
                        <span style="float: right; color: #8492a6; font-size: 13px">
                          {{ item.code }}
                        </span>
                      </el-option>
                    </el-select>
                  </el-form-item>
                  <el-form-item :label="$t('browser.timezone')">
                    <el-switch
                      v-model="form['time-zone'].mode"
                      :active-value="2"
                      :inactive-value="1"
                    />
                    <span style="margin-left: 10px">{{ $t('browser.timezone_tips') }}</span>
                    <el-select
                      v-if="form['time-zone'].mode == 1"
                      v-model="form['time-zone'].name"
                      :placeholder="$t('browser.select')"
                      style="width: 100%"
                      @change="
                        select => {
                          const selItem = TimeZones.find(item => item.text == select)
                          form['time-zone'].value = selItem.offset
                          form['time-zone'].zone = getZone(selItem.offset)
                          form['time-zone'].utc = selItem.utc[0]
                        }
                      "
                    >
                      <el-option v-for="(item, i) in TimeZones" :key="i" :value="item.text" />
                    </el-select>
                  </el-form-item>
                  <div id="adv-privacy" class="adv-anchor" />
                  <el-form-item :label="$t('browser.webrtc')">
                    <el-radio-group v-model="form.webrtc.mode">
                      <el-radio-button :label="0">{{ $t('browser.replace') }}</el-radio-button>
                      <el-radio-button :label="1">{{ $t('browser.allow') }}</el-radio-button>
                      <el-radio-button :label="2">{{ $t('browser.block') }}</el-radio-button>
                    </el-radio-group>
                  </el-form-item>
                  <el-form-item :label="$t('browser.location')">
                    <el-radio-group v-model="form.location.enable">
                      <el-radio-button label="0">{{ $t('browser.ask') }}</el-radio-button>
                      <el-radio-button label="1">{{ $t('browser.allow') }}</el-radio-button>
                      <el-radio-button label="2">{{ $t('browser.block') }}</el-radio-button>
                    </el-radio-group>
                    <div v-if="form.location.enable != 2">
                      <el-switch
                        v-model="form.location.mode"
                        :active-value="2"
                        :inactive-value="1"
                      />
                      <span style="margin-left: 10px">{{ $t('browser.location_tips') }}</span>
                      <div v-if="form.location.mode == 1">
                        <el-form-item :label="$t('browser.longitude')" label-width="80px">
                          <el-input v-model="form.location.longitude" style="width: 100px" />
                        </el-form-item>
                        <el-form-item :label="$t('browser.latitude')" label-width="80px">
                          <el-input v-model="form.location.latitude" style="width: 100px" />
                        </el-form-item>
                        <el-form-item :label="$t('browser.precision')" label-width="80px">
                          <el-input v-model="form.location.precision" style="width: 100px" />
                        </el-form-item>
                      </div>
                    </div>
                  </el-form-item>
                  <div id="adv-device" class="adv-anchor" />
                  <el-form-item :label="$t('browser.screen')">
                    <el-radio-group v-model="form.screen.mode">
                      <el-radio-button :label="0">{{ $t('browser.system_match') }}</el-radio-button>
                      <el-radio-button :label="1">{{ $t('browser.custom') }}</el-radio-button>
                    </el-radio-group>
                    <el-select
                      v-if="form.screen.mode === 1"
                      v-model="form.screen._value"
                      :placeholder="$t('browser.select')"
                      style="margin-left: 10px"
                    >
                      <el-option
                        v-for="(item, i) in resolutionList"
                        :key="i"
                        :value="item"
                        :label="item"
                      />
                    </el-select>
                  </el-form-item>
                  <el-form-item :label="$t('browser.fonts')">
                    <el-radio-group v-model="form.fonts.mode">
                      <el-radio-button :label="0">
                        {{ $t('browser.system_default') }}
                      </el-radio-button>
                      <el-radio-button :label="1">{{ $t('browser.random_match') }}</el-radio-button>
                    </el-radio-group>
                  </el-form-item>
                  <div id="adv-graphic" class="adv-anchor" />
                  <el-form-item :label="$t('browser.canvas')">
                    <el-radio-group v-model="form.canvas.mode">
                      <el-radio-button :label="0">{{ $t('browser.default') }}</el-radio-button>
                      <el-radio-button :label="1">{{ $t('browser.random') }}</el-radio-button>
                    </el-radio-group>
                  </el-form-item>
                  <el-form-item :label="$t('browser.webgl_img')">
                    <el-radio-group v-model="form['webgl-img'].mode">
                      <el-radio-button :label="0">{{ $t('browser.default') }}</el-radio-button>
                      <el-radio-button :label="1">{{ $t('browser.random') }}</el-radio-button>
                    </el-radio-group>
                  </el-form-item>
                  <el-form-item :label="$t('browser.webgl')">
                    <el-radio-group v-model="form.webgl.mode">
                      <el-radio-button :label="0">{{ $t('browser.default') }}</el-radio-button>
                      <el-radio-button :label="1">{{ $t('browser.custom') }}</el-radio-button>
                    </el-radio-group>
                  </el-form-item>
                  <template v-if="form.webgl.mode == 1">
                    <el-form-item :label="$t('browser.webgl_manu')">
                      <el-select v-model="form.webgl.vendor" :placeholder="$t('browser.select')">
                        <el-option v-for="(item, i) in WebGLVendors" :key="i" :value="item" />
                        <!-- <el-option value="Google Inc. (NVIDIA)" /> -->
                      </el-select>
                    </el-form-item>
                    <el-form-item :label="$t('browser.webgl_render')">
                      <el-select
                        v-model="form.webgl.render"
                        :placeholder="$t('browser.select')"
                        style="width: 100%"
                      >
                        <el-option v-for="(item, i) in WebGLRenders" :key="i" :value="item" />
                      </el-select>
                    </el-form-item>
                  </template>
                  <el-form-item :label="$t('browser.audio')">
                    <el-radio-group v-model="form['audio-context'].mode">
                      <el-radio-button :label="0">{{ $t('browser.default') }}</el-radio-button>
                      <el-radio-button :label="1">{{ $t('browser.random') }}</el-radio-button>
                    </el-radio-group>
                  </el-form-item>
                  <!-- <el-form-item :label="$t('browser.media')">
                <el-radio-group v-model="form.media.mode">
                  <el-radio-button :label="0">{{ $t('browser.default') }}</el-radio-button>
                  <el-radio-button :label="1">{{ $t('browser.random') }}</el-radio-button>
                </el-radio-group>
              </el-form-item> -->
                  <el-form-item :label="$t('browser.client_rects')">
                    <el-radio-group v-model="form['client-rects'].mode">
                      <el-radio-button :label="0">{{ $t('browser.default') }}</el-radio-button>
                      <el-radio-button :label="1">{{ $t('browser.random') }}</el-radio-button>
                    </el-radio-group>
                  </el-form-item>
                  <el-form-item :label="$t('browser.speech_voices')">
                    <el-radio-group v-model="form['speech_voices'].mode">
                      <el-radio-button :label="0">{{ $t('browser.default') }}</el-radio-button>
                      <el-radio-button :label="1">{{ $t('browser.random') }}</el-radio-button>
                    </el-radio-group>
                  </el-form-item>
                  <el-form-item :label="$t('browser.cpu')">
                    <el-select v-model="form.cpu.value" style="width: 60px">
                      <el-option :value="2" />
                      <el-option :value="4" />
                      <el-option :value="6" />
                      <el-option :value="8" />
                      <el-option :value="12" />
                    </el-select>
                    &nbsp;
                    <span>{{ $t('browser.cpu_unit') }}</span>
                  </el-form-item>
                  <el-form-item :label="$t('browser.memory')">
                    <el-select v-model="form.memory.value" style="width: 60px">
                      <el-option :value="2" />
                      <el-option :value="4" />
                      <el-option :value="8" />
                      <el-option :value="16" />
                      <el-option :value="32" />
                      <el-option :value="64" />
                    </el-select>
                    &nbsp;
                    <span>GB</span>
                  </el-form-item>
                  <el-form-item :label="$t('browser.device')" style="height: 36px">
                    <el-radio-group v-model="form['device-name'].mode">
                      <el-radio-button :label="0">{{ $t('browser.default') }}</el-radio-button>
                      <el-radio-button :label="1">{{ $t('browser.custom') }}</el-radio-button>
                    </el-radio-group>
                    <div v-if="form['device-name'].mode == 1" style="display: inline-block">
                      <el-input
                        v-model="form['device-name'].value"
                        style="width: 200px; margin-left: 10px"
                      />
                      <el-button type="text" @click="onReRandomComputerName">
                        {{ $t('browser.random_change') }}
                      </el-button>
                    </div>
                  </el-form-item>
                  <el-form-item :label="$t('browser.mac')" style="height: 36px">
                    <el-radio-group v-model="form.mac.mode">
                      <el-radio-button :label="0">{{ $t('browser.default') }}</el-radio-button>
                      <el-radio-button :label="1">{{ $t('browser.custom') }}</el-radio-button>
                    </el-radio-group>
                    <div v-if="form.mac.mode == 1" style="display: inline-block">
                      <el-input v-model="form.mac.value" style="width: 200px; margin-left: 10px" />
                      <el-button type="text" @click="onReRandomAddr">
                        {{ $t('browser.random_change') }}
                      </el-button>
                    </div>
                  </el-form-item>
                  <el-form-item :label="$t('browser.dnt')">
                    <el-switch v-model="form.dnt.value" :active-value="1" :inactive-value="0" />
                  </el-form-item>
                  <el-form-item :label="$t('browser.ssl')">
                    <el-radio-group v-model="form.ssl.mode">
                      <el-radio-button :label="1">{{ $t('browser.enable') }}</el-radio-button>
                      <el-radio-button :label="0">{{ $t('browser.disable') }}</el-radio-button>
                    </el-radio-group>
                  </el-form-item>
                  <el-form-item v-if="form.ssl.mode == 1" :label="$t('browser.ssl_disabled')">
                    <el-checkbox-group v-model="form.ssl.value">
                      <el-checkbox v-for="(val, key) in SSL" :key="key" :label="val">
                        {{ key }}
                      </el-checkbox>
                    </el-checkbox-group>
                  </el-form-item>
                  <el-form-item :label="$t('browser.port_scan')">
                    <el-radio-group v-model="form['port-scan'].mode">
                      <el-radio-button :label="1">{{ $t('browser.enable') }}</el-radio-button>
                      <el-radio-button :label="0">{{ $t('browser.disable') }}</el-radio-button>
                    </el-radio-group>
                  </el-form-item>
                  <el-form-item
                    v-if="form['port-scan'].mode == 1"
                    :label="$t('browser.enable_ports')"
                  >
                    <el-input
                      :value="form['port-scan'].value.join(',')"
                      :placeholder="$t('browser.enable_ports_tips')"
                      @input="value => (form['port-scan'].value = value.split(','))"
                      @change="
                        value =>
                          (form['port-scan'].value = value
                            .split(',')
                            .filter(item => /^\d+$/.test(item)))
                      "
                    />
                  </el-form-item>
                  <el-form-item :label="$t('browser.gpu')">
                    <el-switch v-model="form.gpu.value" :active-value="1" :inactive-value="0" />
                  </el-form-item>
                </div>
              </el-timeline-item>
              <el-timeline-item :hide-timestamp="true" />
            </el-timeline>
          </el-form>
        </div>
        <div class="dialog-footer">
          <el-button size="medium" @click="dialogFormVisible = false">
            {{ $t('browser.cancel') }}
          </el-button>
          <el-button
            type="primary"
            size="medium"
            @click="dialogStatus === 'create' ? onCreateData() : onUpdateData()"
          >
            {{ $t('browser.confirm') }}
          </el-button>
        </div>
      </div>
    </el-drawer>
    <el-dialog
      :visible.sync="dialogCookieFormatVisible"
      :title="$t('browser.cookie.format_title')"
      class="dialog-cookie"
    >
      <el-input v-model="cookieFormat" type="textarea" :rows="19" />
      <span slot="footer" class="dialog-footer">
        <el-tooltip
          v-model="copied"
          :manual="true"
          :hide-after="3000"
          :content="$t('browser.cookie.copied')"
          placement="top"
        >
          <el-button v-clipboard="() => cookieFormat" v-clipboard:success="onCopy" type="primary">
            {{ $t('browser.cookie.copy') }}
          </el-button>
        </el-tooltip>
        <el-button @click="dialogCookieFormatVisible = false">
          {{ $t('browser.cookie.close') }}
        </el-button>
      </span>
    </el-dialog>
    <el-dialog :visible.sync="dialogVisible" title="批量创建">
      <el-form :model="form">
        <el-form-item label="环境数量">
          <el-input v-model.number="form.numberOfEnvironments" type="number" min="1" />
        </el-form-item>
        <el-form-item label="代理类型">
          <el-select v-model="form.proxyType" placeholder="请选择">
            <el-option label="默认" value="默认" />
            <el-option label="不使用代理" value="不使用代理" />
            <el-option label="HTTP" value="HTTP" />
            <el-option label="HTTPS" value="HTTPS" />
            <el-option label="SOCKS5" value="SOCKS5" />
          </el-select>
        </el-form-item>
        <el-form-item label="代理API链接">
          <el-input v-model="form.proxyAPI" placeholder="请输入" />
        </el-form-item>
      </el-form>
      <div slot="footer" class="dialog-footer">
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleBatchCreate">确认</el-button>
      </div>
    </el-dialog>

    <el-dialog v-model="showSetDialog" title="IP查询API设置" :visible.sync="showSetDialog">
      <el-form :model="form">
        <el-input v-model="apiLink" placeholder="请输入IP查询API链接" />
      </el-form>
      <span slot="footer" class="dialog-footer">
        <el-button @click="showSetDialog = false">取消</el-button>
        <el-button type="primary" @click="saveSettings">保存</el-button>
      </span>
    </el-dialog>

    <el-dialog :title="'编辑分组'" :visible.sync="dialogBatchSetGroupVisible" width="30%">
      <el-form>
        <el-form-item :label="$t('browser.group')">
          <el-select v-model="selectedGroup" :placeholder="$t('browser.select')">
            <el-option v-for="item in GroupList" :key="item.id" :value="item.name" />
          </el-select>
        </el-form-item>
      </el-form>
      <span slot="footer" class="dialog-footer">
        <el-button @click="dialogBatchSetGroupVisible = false">取消</el-button>
        <el-button type="primary" @click="applyBatchSetGroup">保存</el-button>
      </span>
    </el-dialog>

    <el-dialog title="同步器 · 宫格排列窗口" :visible.sync="syncDialogVisible" width="560px">
      <div class="sync-tip">勾选要打开的环境，确认后自动启动并按宫格平铺窗口：</div>
      <el-checkbox-group v-model="syncEnvIds">
        <el-checkbox v-for="env in syncEnvList" :key="env.id" :label="String(env.id)" class="sync-env-item">
          {{ env.name }} <span class="sync-env-group">{{ env.group }}</span>
        </el-checkbox>
      </el-checkbox-group>
      <div v-if="syncEnvList.length === 0" class="sync-tip">暂无环境，请先创建环境</div>
      <span slot="footer" class="dialog-footer">
        <el-button @click="syncDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="gridLoading" @click="confirmSyncDialog">启动并排列</el-button>
      </span>
    </el-dialog>

    <el-dialog title="导出环境" :visible.sync="exportVisible" width="520px">
      <el-form label-width="92px" size="small">
        <el-form-item label="导出范围">
          <el-radio-group v-model="exportScope">
            <el-radio-button label="selected" :disabled="selectedRows.length === 0">
              选中环境 ({{ selectedRows.length }})
            </el-radio-button>
            <el-radio-button label="filtered">当前列表 ({{ list.length }})</el-radio-button>
            <el-radio-button label="all">全部环境 ({{ allList.length }})</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="导出格式">
          <el-radio-group v-model="exportFormat">
            <el-radio-button label="json">JSON（完整配置，可重新导入）</el-radio-button>
            <el-radio-button label="csv">CSV（清单表格）</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="预览">
          <div class="export-preview">
            将导出 <b>{{ exportRows.length }}</b> 个环境
            <span v-if="exportFormat === 'json'">，包含全部指纹、代理、Cookie 等配置</span>
            <span v-else>，列：序号、名称、分组、代理、操作系统、备注、创建时间</span>
          </div>
        </el-form-item>
        <div class="sync-tip">JSON 可在环境列表工具栏「导入」中恢复；CSV 适合表格查看与团队交接。</div>
      </el-form>
      <span slot="footer" class="dialog-footer">
        <el-button @click="exportVisible = false">取消</el-button>
        <el-button type="primary" icon="el-icon-download" @click="doExportFile">导出下载</el-button>
      </span>
    </el-dialog>

    <el-dialog title="批量设置代理" :visible.sync="batchProxyVisible" width="480px">
      <el-form label-width="96px" size="small">
        <el-form-item label="代理模式">
          <el-radio-group v-model="batchProxyMode">
            <el-radio-button label="system">系统代理</el-radio-button>
            <el-radio-button label="none">不使用代理</el-radio-button>
            <el-radio-button label="library">代理库</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item v-if="batchProxyMode === 'library'" label="选择代理">
          <el-select v-model="batchProxyId" filterable placeholder="选择已保存的代理" style="width: 100%">
            <el-option
              v-for="p in proxyList"
              :key="p.id"
              :label="(p.name || p.host) + ' · ' + p.protocol + ' ' + p.host + ':' + p.port"
              :value="p.id"
            />
          </el-select>
          <div v-if="proxyList.length === 0" class="sync-tip" style="margin-top: 6px">
            代理库为空，请先到「代理」页添加。
          </div>
        </el-form-item>
        <div class="sync-tip">将应用到已勾选的 {{ selectedRows.length }} 个环境。</div>
      </el-form>
      <span slot="footer" class="dialog-footer">
        <el-button @click="batchProxyVisible = false">取消</el-button>
        <el-button type="primary" @click="applyBatchProxy">应用</el-button>
      </span>
    </el-dialog>

    <el-dialog title="批量修改备注" :visible.sync="batchNoteVisible" width="440px">
      <el-input v-model="batchNoteText" type="textarea" :rows="3" placeholder="输入备注内容（留空可清空备注）" />
      <div class="sync-tip" style="margin-top: 8px">将覆盖已勾选的 {{ selectedRows.length }} 个环境的备注。</div>
      <span slot="footer" class="dialog-footer">
        <el-button @click="batchNoteVisible = false">取消</el-button>
        <el-button type="primary" @click="applyBatchNote">保存</el-button>
      </span>
    </el-dialog>

    <el-drawer title="环境启动日志" :visible.sync="envLogVisible" size="480px" @close="stopEnvLog">
      <div class="env-log-wrap">
        <div class="elog-head">
          <div class="elog-row">
            <span class="k">环境</span>
            <span class="v">{{ (envLogRow && envLogRow.name) || '-' }} <span class="muted-id">ID {{ (envLogRow && envLogRow.id) || '-' }}</span></span>
          </div>
          <div class="elog-row">
            <span class="k">运行状态</span>
            <span class="v">
              <el-tag :type="envLogData.info.running ? 'success' : 'info'" size="mini">
                {{ envLogData.info.running ? '运行中' : '未运行' }}
              </el-tag>
            </span>
          </div>
          <div class="elog-row">
            <span class="k">进程 PID</span>
            <span class="v">{{ envLogData.info.pid || '-' }}</span>
          </div>
          <div class="elog-row">
            <span class="k">CDP 管道</span>
            <span class="v">{{ envLogData.info.cdpReadyAt ? '已连接' : '未连接' }}</span>
          </div>
          <div class="elog-row">
            <span class="k">启动耗时</span>
            <span class="v">{{ envLogData.info.launchMs ? envLogData.info.launchMs + ' ms' : '-' }}</span>
          </div>
          <div class="elog-row">
            <span class="k">最近退出</span>
            <span class="v">{{ envLogData.info.lastExitAt ? fmtLogTime(envLogData.info.lastExitAt) : '-' }}</span>
          </div>
          <div class="elog-row">
            <span class="k">数据目录</span>
            <span class="v mono small">{{ envLogData.info.profileDir || '-' }}</span>
          </div>
          <div class="elog-row">
            <span class="k">日志文件</span>
            <span class="v mono small">{{ envLogData.info.logFile || '-' }}</span>
          </div>
        </div>
        <div class="elog-toolbar">
          <span>持久化记录（最近 200 条，每 2.5 秒自动刷新）</span>
          <div class="elog-actions">
            <el-button size="mini" icon="el-icon-refresh" @click="loadEnvLog">刷新</el-button>
            <el-button size="mini" icon="el-icon-download" :disabled="!envLogData.logs.length" @click="downloadEnvLog">导出</el-button>
            <el-button size="mini" icon="el-icon-delete" :disabled="!envLogData.logs.length" @click="clearEnvLog">清空</el-button>
          </div>
        </div>
        <div class="elog-list">
          <div v-for="(l, i) in envLogData.logs" :key="i" class="elog-item">
            <span class="t">{{ fmtLogTime(l.t) }}</span>
            <span class="m">{{ l.msg }}</span>
          </div>
          <div v-if="!envLogData.logs.length" class="elog-empty">
            暂无日志。启动一次环境后会记录数据复制、CDP 连接、指纹配置与退出过程。
          </div>
        </div>
        <div v-if="envLogData.info.stderrTail" class="elog-stderr">
          <div class="k">进程 stderr（尾部）</div>
          <pre>{{ envLogData.info.stderrTail }}</pre>
        </div>
      </div>
    </el-drawer>

    <el-dialog title="快捷模块管理" :visible.sync="moduleDialogVisible" width="420px">
      <div class="sync-tip">勾选要在左侧快捷操作台显示的模块：</div>
      <el-checkbox-group v-model="moduleTemp">
        <el-checkbox v-for="m in moduleOptions" :key="m.key" :label="m.key" class="sync-env-item">
          {{ m.label }}
        </el-checkbox>
      </el-checkbox-group>
      <span slot="footer" class="dialog-footer">
        <el-button @click="moduleDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="saveModules">保存</el-button>
      </span>
    </el-dialog>
    </section>
  </div>
</template>

<script>
import {
  getBrowserList,
  getGlobalData,
  setGlobalData,
  addBrowser,
  updateBrowser,
  deleteBrowser,
  chromeSend,
  chromeSendTimeout,
  updateRuningState,
  getGroupList
} from '@/api/native'
import { saveAs } from 'file-saver'
import waves from '@/directive/waves' // waves directive
import random from 'random'
import {
  // parseTime,
  genRandomMacAddr,
  genRandomComputerName,
  genRandomSpeechVoices,
  getRandomCpuCore,
  getRandomMemorySize,
  genUserAgent,
  getUaFullVersion
} from '@/utils'
// import Pagination from '@/components/Pagination' // secondary package based on el-pagination
import TimeZones from '@/utils/timezones.json'
import Languages from '@/utils/languages.json'
import SSL from '@/utils/ssl.json'
import Versions from '@/utils/versions.json'
import uaFullVersions from '@/utils/ua-full-versions.json'
import WebGLRenders from '@/utils/webgl.json'
import { getFontList } from '@/utils/fonts'

let IPGeo = {}
let fontList = []
let osVer = '10.0'
let chromeVer = ''
// const sslList = ['0xc02c', '0xa02c', '0xb02c', '0xd02c', '0xe02c', '0xf02c']
let tooltipTimer
const chromiumCoreVer =
  Number(navigator.userAgentData.brands.find(item => item.brand === 'Chromium')?.version) || 117
const coreVersions = Array.from(new Set(Versions.map(item => Number(item.split('.')[0]))))
for (let i = Math.max(...coreVersions) + 1; i <= chromiumCoreVer; i++) {
  coreVersions.unshift(i)
  Versions.unshift(`${i}.0.0.0`)
}

export default {
  name: 'ComplexTable',
  components: {
    // Pagination
  },
  directives: { waves },
  filters: {
    statusFilter(status) {
      const statusMap = {
        published: 'success',
        draft: 'info',
        deleted: 'danger'
      }
      return statusMap[status]
    }
  },
  data() {
    const validateCookie = (rule, value, callback) => {
      if (this.form.cookie.mode === 0) {
        this.form.cookie.value = ''
        callback()
        return
      }

      let json
      try {
        // eslint-disable-next-line no-eval
        json = eval(`(${value})`)
      } catch {
        callback(new Error(this.$t('browser.cookie.format_error')))
        return
      }

      if (Object.prototype.toString.call(json) !== '[object Array]') {
        callback(new Error(this.$t('browser.cookie.format_error')))
        return
      }

      const setDefaultValue = (obj, key, value) => {
        if (obj[key] === undefined) {
          obj[key] = value
        }
      }

      json = json.map(item => {
        const cookie = {}
        Object.keys(item).forEach(key => {
          let newKey = key.substring(0, 1).toLowerCase() + key.substring(1)
          if (newKey === 'samesite') {
            newKey = 'sameSite'
          }
          cookie[newKey] = item[key]
        })

        setDefaultValue(cookie, 'sameSite', '')
        setDefaultValue(cookie, 'session', false)
        setDefaultValue(cookie, 'secure', false)
        setDefaultValue(cookie, 'httpOnly', false)

        return cookie
      })

      const checkNameValue = json.every(item => {
        return item.name && item.value && item.domain
      })

      if (!checkNameValue) {
        callback(new Error(this.$t('browser.cookie.format_error')))
        return
      }

      // this.form.cookie.mode = 1
      this.form.cookie.value = json
      callback()
    }
    return {
      currentEditingRow: null,
      showSetDialog: false,
      showSetApiDialog: false,
      dialogBatchSetGroupVisible: false,
      selectedGroup: '默认分组',
      apiLink: '',
      saveApi: false,
      selectedRows: [],
      chromeVer: '',
      tableKey: 0,
      list: null,
      listLoading: true,
      formTab: 'basic',
      enabledModules: ['sync', 'speed', 'batch', 'close'],
      moduleDialogVisible: false,
      moduleTemp: [],
      batchProxyVisible: false,
      batchProxyMode: 'system',
      batchProxyId: '',
      batchNoteVisible: false,
      batchNoteText: '',
      exportVisible: false,
      exportScope: 'filtered',
      exportFormat: 'json',
      envCols: { id: true, group: true, proxy: true, os: false, note: true, created: true },
      envSort: { prop: null, order: null },
      envLogVisible: false,
      envLogRow: null,
      envLogData: { info: {}, logs: [] },
      envLogTimer: null,
      moduleOptions: [
        { key: 'sync', label: '同步器 · 宫格排列窗口' },
        { key: 'speed', label: '代理全测速' },
        { key: 'batch', label: '批量创建环境' },
        { key: 'close', label: '关闭全部环境' }
      ],
      advSections: [
        { id: 'adv-fp', label: '基础指纹' },
        { id: 'adv-privacy', label: '隐私与网络' },
        { id: 'adv-device', label: '设备与硬件' },
        { id: 'adv-graphic', label: '图形与媒体' }
      ],
      favorites: {},
      compact: typeof window !== 'undefined' ? window.innerWidth < 1150 : false,
      runningIds: [],
      proxyList: [],
      gridLoading: false,
      allList: [],
      viewMode: 'list',
      recentList: [],
      syncDialogVisible: false,
      syncDialogLoading: false,
      syncEnvList: [],
      syncEnvIds: [],
      testingProxies: false,
      listQuery: {
        page: 1,
        limit: 5,
        title: undefined,
        group: ''
      },
      dialogFormVisible: false,
      dialogVisible: false,
      dialogStatus: '',
      dialogCookieFormatVisible: false,
      textMap: {
        update: this.$t('browser.edit'),
        create: this.$t('browser.add')
      },
      form: {
        numberOfEnvironments: 1,
        proxyType: '默认',
        proxyAPI: '',
        proxy: {},
        cookie: {},
        homepage: {},
        ua: {},
        'ua-full-version': {},
        'sec-ch-ua': {},
        'ua-language': {},
        'time-zone': {},
        location: {},
        screen: {},
        fonts: {},
        canvas: {},
        'webgl-img': {},
        webgl: {},
        'audio-context': {},
        media: {},
        'client-rects': {},
        speech_voices: {},
        ssl: {},
        cpu: {},
        memory: {},
        'device-name': {},
        mac: {},
        dnt: {},
        'port-scan': {},
        gpu: {},
        webrtc: {}
      },
      rules: {
        // name: [{ required: true, message: this.$t('browser.required'), trigger: 'change' }],
        'proxy.value': [
          {
            required: true,
            message: this.$t('browser.required'),
            trigger: 'change'
          }
        ],
        'proxy.host': [
          {
            required: true,
            message: this.$t('browser.required'),
            trigger: 'change'
          }
        ],
        'cookie.jsonStr': [{ validator: validateCookie, trigger: 'blur' }]
      },
      downloadLoading: false,
      platforms: ['Win 7', 'Win 8', 'Win 10', 'Win 11'],
      WebGLVendors: Array.from(
        new Set(
          WebGLRenders.map(item => {
            const match = item.match(/\((.+?),/)
            if (match && match[1]) {
              return `Google Inc. (${match[1]})`
            }
          })
        )
      ),
      WebGLRenders: WebGLRenders,
      resolutionList: [
        '800 x 600',
        '1024 x 768',
        '1280 x 720',
        '1280 x 800',
        '1280 x 960',
        '1280 x 1024',
        '1360 x 768',
        '1400 x 900',
        '1400 x 1050',
        '1600 x 900',
        '1600 x 1200',
        '1920 x 1080',
        '1920 x 1200',
        '2048 x 1152',
        '2304 x 1440',
        '2560 x 1440',
        '2560 x 1600',
        '2880 x 1800',
        '5120 x 2880'
      ],
      TimeZones,
      Languages,
      SSL,
      Versions: coreVersions,
      cookieFormat: `[{
        "name": "cookie1",
        "value": "1",
        "domain": ".xxx.com",
        "path": "/",
        "session": false,
        "httpOnly": false,
        "secure": false,
        "sameSite": "None"
      }, {
        "name": "cookie2",
        "value": "2",
        "domain": ".xxx.com",
        "path": "/",
        "session": false,
        "httpOnly": false,
        "secure": false,
        "sameSite": "None"
      }]`,
      copied: false,
      checkProxyState: {
        checking: false
      },
      GroupList: []
    }
  },
  computed: {
    language() {
      return this.$store.getters.language
    }
  },
  watch: {
    'form.proxy.host': function (newVal, oldVal) {
      const parts = newVal.split(':')
      if (parts.length === 4) {
        this.form.proxy.host = parts[0]
        this.form.proxy.port = parts[1]
        this.form.proxy.user = parts[2]
        this.form.proxy.pass = parts[3]
      } else if (parts.length === 2) {
        this.form.proxy.host = parts[0]
        this.form.proxy.port = parts[1]
        this.form.proxy.user = ''
        this.form.proxy.pass = ''
      }
    },
    'form.screen._value'(val) {
      const wh = val.split('x')
      this.form.screen.width = parseInt(wh[0])
      this.form.screen.height = parseInt(wh[1])
    },
    'form.chrome_version'(val) {
      if (val === '默认') {
        val = chromiumCoreVer
        this.form.ua.mode = 0
      } else {
        this.form.ua.mode = 1
      }
      this.form['sec-ch-ua'].value.forEach(item => {
        if (item.brand === 'Chromium') {
          item.version = val
        }
      })

      const curVers = Versions.filter(item => Number(item.split('.')[0]) === val)
      chromeVer = curVers[random.int(0, curVers.length - 1)]
      this.form.ua.value = genUserAgent(osVer, chromeVer)
      this.form['ua-full-version'].value = getUaFullVersion(uaFullVersions, chromeVer)
    },
    'form.os'(val) {
      switch (val) {
        case 'Win 7':
          osVer = '6.1'
          break
        case 'Win 8':
          osVer = '6.2'
          break
        case 'Win 10':
        case 'Win 11':
          osVer = '10.0'
          break
      }

      this.form.ua.value = genUserAgent(osVer, chromeVer)

      let vers = Array.from(new Set(Versions.map(item => Number(item.split('.')[0]))))
      if (val === 'Win 7' || val === 'Win 8') {
        vers = vers.filter(item => item <= 109)
      }
      vers.unshift('默认')
      this.Versions = vers
      if (!vers.includes(this.form.chrome_version)) {
        this.form.chrome_version = vers[0]
      }
    },
    'form.webgl.vendor': {
      handler(val) {
        if (!val) return
        const vendor = val.match(/\((.+?)\)/)[1]
        this.WebGLRenders = WebGLRenders.filter(item => item.match(/\((.+?),/)[1] === vendor)
        if (!this.WebGLRenders.includes(this.form.webgl.render)) {
          this.form.webgl.render =
            this.WebGLRenders.length > 0
              ? this.WebGLRenders[random.int(0, this.WebGLRenders.length - 1)]
              : ''
        }
      },
      immediate: true,
      deep: true
    }
  },
  beforeDestroy() {
    this.stopStateStream()
    if (this._statePoll) {
      clearInterval(this._statePoll)
      this._statePoll = null
    }
    if (this._onFocusRefresh) {
      window.removeEventListener('focus', this._onFocusRefresh)
      this._onFocusRefresh = null
    }
    if (this._onVisRefresh) {
      document.removeEventListener('visibilitychange', this._onVisRefresh)
      this._onVisRefresh = null
    }
  },
  beforeCreate() {
    window._updateState = runingIds => {
      const ids = (runingIds || []).map(String)
      this.runningIds = ids
      const apply = item => {
        this.$set(item, 'isRunning', ids.includes(String(item.id)))
        this.$set(item, 'runLoading', false)
        return item
      }
      this.list = (this.list || []).map(apply)
      this.allList = (this.allList || []).map(apply)
    }
    window.updateLaunchError = (envId, message) => {
      ;(this.list || []).forEach(item => {
        if (String(item.id) === String(envId)) item.runLoading = false
      })
      this.$notify.error({
        title: '启动失败',
        message: String(message || '未知错误'),
        duration: 8000
      })
    }
  },
  async created() {
    await this.getList()
    this.startStateStream()
    this._onFocusRefresh = () => updateRuningState()
    window.addEventListener('focus', this._onFocusRefresh)
    this._onVisRefresh = () => {
      if (!document.hidden) updateRuningState()
    }
    document.addEventListener('visibilitychange', this._onVisRefresh)
    this._statePoll = setInterval(() => {
      if (!document.hidden) updateRuningState()
    }, 10000)

    this.$watch(
      () => this.form['ua-language'].language,
      val => {
        this.form['ua-language'].value = [val, val.split('-')[0]].join(',')
        this.form['time-zone'].locale = val
      }
    )
    const store = await getGlobalData()
    const storedApiLink = store.apiLink
    if (storedApiLink) {
      this.apiLink = storedApiLink
    }

    const res = await fetch(this.apiLink)
      .then(req => req.json())
      .catch(console.warn)

    if (res) {
      IPGeo = res
    }

    fontList = getFontList()
  },
  async mounted() {
    try {
      const fav = JSON.parse(localStorage.getItem('vb_favorites') || '{}')
      if (fav && typeof fav === 'object') this.favorites = fav
    } catch (e) {
      // ignore
    }
    this.checkApiLinkSet()
    try {
      const savedFilters = JSON.parse(localStorage.getItem('vb_env_filters') || 'null')
      if (savedFilters && typeof savedFilters === 'object') {
        if (typeof savedFilters.title === 'string') this.listQuery.title = savedFilters.title
        if (typeof savedFilters.group === 'string') this.listQuery.group = savedFilters.group
      }
    } catch (e) {
      // ignore
    }
    try {
      const savedCols = JSON.parse(localStorage.getItem('vb_env_cols') || 'null')
      if (savedCols && typeof savedCols === 'object') {
        this.envCols = { ...this.envCols, ...savedCols }
      }
    } catch (e) {
      // ignore
    }
    try {
      const savedSort = JSON.parse(localStorage.getItem('vb_env_sort') || 'null')
      if (savedSort && savedSort.prop) this.envSort = savedSort
    } catch (e) {
      // ignore
    }
    try {
      const mods = JSON.parse(localStorage.getItem('vb_sidebar_modules') || 'null')
      if (Array.isArray(mods)) {
        const valid = mods.filter(k => ['sync', 'speed', 'batch', 'close'].includes(k))
        this.enabledModules = valid
      }
    } catch (e) {
      // ignore
    }
    try {
      const rec = JSON.parse(localStorage.getItem('vb_recent') || '[]')
      if (Array.isArray(rec)) this.recentList = rec
    } catch (e) {
      this.recentList = []
    }
    this.GroupList = await getGroupList()
    this.GroupList.unshift({
      id: 0,
      name: this.$t('group.default')
    })
    this.$watch('$route.query', () => this.applyRouteQuery(), { immediate: true })
    if (this.listQuery.title || this.listQuery.group) this.handleFilter()
  },
  computed: {
    sideGroups() {
      return (this.GroupList || []).filter(g => g && g.name)
    },
    runningCount() {
      return (this.runningIds || []).length
    },
    favoriteCount() {
      return Object.keys(this.favorites || {}).length
    },
    proxySummary() {
      const p = (this.form && this.form.proxy) || {}
      const mode = Number(p.mode)
      if (mode === 1) return '不使用代理'
      if (mode === 2) return `${p.protocol || 'HTTP'} ${p.host || ''}:${p.port || ''}`.trim()
      return '系统代理'
    },
    exportRows() {
      if (this.exportScope === 'selected') return this.selectedRows || []
      if (this.exportScope === 'all') return this.allList || []
      return this.list || []
    },
    proxyHealth() {
      const arr = this.proxyList || []
      const tested = arr.filter(p => p.status === 'ok' || p.status === 'fail')
      if (!arr.length || !tested.length) return { pct: 100, text: '全部连通正常' }
      const ok = tested.filter(p => p.status === 'ok').length
      return {
        pct: Math.round((ok / tested.length) * 100),
        text: ok === tested.length ? '全部连通正常' : `${tested.length - ok} 个不可用`
      }
    },
    recentEnvs() {
      return (this.recentList || [])
        .map(r => (this.allList || []).find(x => String(x.id) === String(r.id)))
        .filter(Boolean)
        .slice(0, 5)
    }
  },
  methods: {
    startStateStream() {
      if (typeof EventSource === 'undefined') return
      const token = (window.__VB__ && window.__VB__.token) || ''
      if (!token) return
      this.stopStateStream()
      try {
        const es = new EventSource('/api/events?token=' + encodeURIComponent(token))
        this._stateStream = es
        es.onmessage = ev => {
          try {
            const data = JSON.parse(ev.data)
            if (!data) return
            if (Array.isArray(data.running) && typeof window._updateState === 'function') {
              window._updateState(data.running)
            }
            if (data.type === 'launch-error' && typeof window.updateLaunchError === 'function') {
              window.updateLaunchError(data.envId, data.error)
            }
          } catch (e) {
            // ignore malformed SSE payload
          }
        }
        es.onerror = () => {
          try {
            es.close()
          } catch (e) {
            // ignore
          }
          if (this._stateStream === es) this._stateStream = null
          if (this._stateRetry) clearTimeout(this._stateRetry)
          this._stateRetry = setTimeout(() => this.startStateStream(), 3000)
        }
      } catch (e) {
        // EventSource unavailable; polling fallback still runs
      }
    },
    stopStateStream() {
      if (this._stateRetry) {
        clearTimeout(this._stateRetry)
        this._stateRetry = null
      }
      if (this._stateStream) {
        try {
          this._stateStream.close()
        } catch (e) {
          // ignore
        }
        this._stateStream = null
      }
    },
    async getList() {
      this.listLoading = true
      this.list = await getBrowserList()
      this.GlobalData = await getGlobalData()
      this.apiLink = this.GlobalData.apiLink || ''
      this.proxyList = Array.isArray(this.GlobalData.proxies) ? this.GlobalData.proxies : []
      this.processUpdateData()
      await updateRuningState()
      this.allList = this.list.slice()
      this.listLoading = false
    },
    selectGroup(name) {
      this.listQuery.group = name || ''
      this.saveEnvFilters()
      this.handleFilter()
    },
    saveEnvFilters() {
      try {
        localStorage.setItem(
          'vb_env_filters',
          JSON.stringify({ title: this.listQuery.title || '', group: this.listQuery.group || '' })
        )
      } catch (e) {
        // ignore
      }
    },
    applyRouteQuery() {
      const q = (this.$route && this.$route.query) || {}
      let handled = false
      if (q.search) {
        this.listQuery.title = String(q.search)
        handled = true
      }
      if (q.new === '1') {
        this.handleCreate()
        handled = true
      }
      if (q.action) {
        const act = String(q.action)
        if (act === 'sync') this.openSyncDialog()
        else if (act === 'speed') this.testAllProxies()
        else if (act === 'closeall') this.closeAllEnvs()
        handled = true
      }
      if (handled) {
        if (q.search) this.handleFilter()
        this.$router.replace({ path: '/index' }).catch(() => {})
      }
    },
    groupCount(name) {
      return (this.allList || []).filter(x => x.group === name).length
    },
    recordRecent(ids) {
      const arr = Array.isArray(ids) ? ids : [ids]
      let rec = (this.recentList || []).slice()
      for (const id of arr) {
        const env = (this.allList || []).find(x => String(x.id) === String(id))
        if (!env) continue
        rec = rec.filter(r => String(r.id) !== String(id))
        rec.unshift({ id: String(id), name: env.name, ts: Date.now() })
      }
      this.recentList = rec.slice(0, 8)
      try {
        localStorage.setItem('vb_recent', JSON.stringify(this.recentList))
      } catch (e) {
        // ignore
      }
    },
    launchRecent(r) {
      const env = (this.allList || []).find(x => String(x.id) === String(r.id))
      if (env) this.handleLaunch(env)
    },
    openModuleDialog() {
      this.moduleTemp = this.enabledModules.slice()
      this.moduleDialogVisible = true
    },
    scrollToAdv(id) {
      const el = document.getElementById(id)
      if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    },
    saveModules() {
      this.enabledModules = this.moduleTemp.slice()
      try {
        localStorage.setItem('vb_sidebar_modules', JSON.stringify(this.enabledModules))
      } catch (e) {
        // ignore
      }
      this.moduleDialogVisible = false
      this.$notify({ title: '已保存', message: '快捷模块设置已更新', type: 'success', duration: 1800 })
    },
    async launchGroup(name) {
      const envs = (this.allList || []).filter(e => e.group === name)
      if (!envs.length) {
        this.$message.info(`分组「${name}」下暂无环境`)
        return
      }
      await this.launchGridIds(envs.map(e => String(e.id)))
    },
    handleFilter() {
      this.listQuery.page = 1
      this.saveEnvFilters()
      this.searchList()
    },
    handleRefresh() {
      this.getList()
    },
    toggleFavorite(row) {
      const id = row.id
      if (this.favorites[id]) {
        this.$delete(this.favorites, id)
      } else {
        this.$set(this.favorites, id, true)
      }
      try {
        localStorage.setItem('vb_favorites', JSON.stringify(this.favorites))
      } catch (e) {
        // ignore
      }
    },
    handleSelectionChange(selection) {
      this.selectedRows = selection
    },
    applySavedProxy(id) {
      const p = this.proxyList.find(item => item.id === id)
      if (!p) return
      this.$set(this.form.proxy, 'mode', 2)
      this.$set(this.form.proxy, 'protocol', String(p.protocol || 'HTTP').toUpperCase())
      this.$set(this.form.proxy, 'host', p.host || '')
      this.$set(this.form.proxy, 'port', String(p.port || ''))
      this.$set(this.form.proxy, 'user', p.user || '')
      this.$set(this.form.proxy, 'pass', p.pass || '')
    },
    async handleGridStart() {
      if (this.selectedRows.length === 0) {
        this.openSyncDialog()
        return
      }
      const ids = this.selectedRows.map(row => row.id.toString())
      await this.launchGridIds(ids)
    },
    async openSyncDialog() {
      try {
        const envs = await getBrowserList()
        this.allList = envs
        this.syncEnvList = envs
        this.syncEnvIds = (this.selectedRows.length
          ? this.selectedRows.map(r => String(r.id))
          : envs.map(e => String(e.id)))
        this.syncDialogVisible = true
      } catch (e) {
        this.$notify.error({ title: '加载环境失败', message: String((e && e.message) || e) })
      }
    },
    async confirmSyncDialog() {
      if (!this.syncEnvIds.length) {
        this.$message.warning('请至少勾选一个环境')
        return
      }
      const ids = this.syncEnvIds.slice()
      this.syncDialogVisible = false
      await this.launchGridIds(ids)
    },
    async launchGridIds(ids) {
      this.gridLoading = true
      try {
        const ret = await chromeSendTimeout('launchGrid', 60000, ids, {
          width: window.screen.availWidth,
          height: window.screen.availHeight
        })
        const data = ret && ret.data ? ret.data : ret || {}
        this.recordRecent(ids)
        this.$notify({
          title: '同步器',
          message: `已启动并排列 ${data.arranged || 0} / ${data.total || ids.length} 个环境窗口`,
          type: 'success',
          duration: 3000
        })
        await updateRuningState()
        await this.getList()
      } catch (e) {
        this.$notify.error({
          title: '同步器失败',
          message: String((e && e.message) || e),
          duration: 6000
        })
      }
      this.gridLoading = false
    },
    proxyCheckUrl(p) {
      const proto = (p.protocol || 'http').toLowerCase()
      const auth = p.user ? encodeURIComponent(p.user) + ':' + encodeURIComponent(p.pass || '') + '@' : ''
      return `${proto}://${auth}${p.host}:${p.port}`
    },
    async testAllProxies() {
      if (this.testingProxies) return
      const list = (this.proxyList || []).slice()
      if (!list.length) {
        this.$message.info('代理库为空，请先到代理页添加代理')
        return
      }
      this.testingProxies = true
      let ok = 0
      const updated = []
      for (const p of list) {
        let status = 'fail'
        try {
          const res = await chromeSendTimeout('checkProxy', 8000, this.proxyCheckUrl(p))
          const val = res && res.data !== undefined ? res.data : res
          status = val && (val.ok === true || val === true) ? 'ok' : 'fail'
        } catch (e) {
          status = 'fail'
        }
        if (status === 'ok') ok++
        updated.push({ ...p, status, lastTest: Date.now() })
      }
      this.proxyList = updated
      try {
        await setGlobalData('proxies', updated)
      } catch (e) {
        // ignore
      }
      this.testingProxies = false
      this.$notify({
        title: '代理测速完成',
        message: `连通 ${ok} / ${updated.length}`,
        type: ok === updated.length ? 'success' : 'warning',
        duration: 2500
      })
    },
    async closeAllEnvs() {
      const running = (this.allList || []).filter(x => x.isRunning)
      if (!running.length) {
        this.$message.info('当前没有正在运行的环境')
        return
      }
      for (const env of running) {
        try {
          await chromeSend('closeBrowser', String(env.id))
        } catch (e) {
          // ignore individual failures
        }
      }
      await updateRuningState()
      await this.getList()
      this.$notify({ title: '已全部关闭', message: `已关闭 ${running.length} 个环境`, type: 'success', duration: 2000 })
    },
    handleBatchStart() {
      if (this.selectedRows.length === 0) {
        this.$notify({
          title: '错误提示',
          message: '至少需要勾选一个环境',
          type: 'warning',
          duration: 2000
        })
        return
      }
      for (let i = 0; i < this.selectedRows.length; i++) {
        const row = this.selectedRows[i]
        this.launchEnvironment(row, i * 2000)
      }
    },
    launchEnvironment(row, delay) {
      setTimeout(() => {
        this.handleLaunch(row)
      }, delay)
    },
    getDefaultForm() {
      const currentZone = this.getCurrentTimeZone()
      // const defaultLanguage = IPGeo.languages?.split(',')[0] || ''
      const cpuCore = getRandomCpuCore()
      const memorySize = getRandomMemorySize(cpuCore)

      return {
        id: undefined,
        name: '',
        group: this.$t('group.default'),
        os: 'Win 11',
        chrome_version: '默认',
        proxy: {
          mode: 0,
          value: '',
          protocol: 'HTTP',
          host: '',
          port: '',
          user: '',
          pass: '',
          API: ''
        },
        cookie: {
          mode: 0,
          value: ''
        },
        homepage: {
          mode: 0,
          value: ''
        },
        ua: {
          mode: 1,
          value: genUserAgent(osVer, chromeVer)
        },
        'ua-full-version': {
          mode: 1,
          value: getUaFullVersion(uaFullVersions, chromeVer)
        },
        'sec-ch-ua': {
          mode: 0,
          value: [
            { brand: 'Chromium', version: chromiumCoreVer },
            { brand: 'Not=A?Brand', version: '99' }
          ]
        },
        'ua-language': {
          mode: 2,
          language: IPGeo.languages?.split(',')[0] || '',
          value: IPGeo.languages
        },
        'time-zone': {
          mode: 2,
          zone: this.getZone(currentZone?.offset || 0),
          utc: currentZone?.utc[0] || '',
          locale: IPGeo.languages?.split(',')[0] || '',
          name: currentZone?.text || '',
          value: currentZone?.offset || 0
        },
        webrtc: {
          mode: 0
        },
        location: {
          mode: 2,
          enable: 1,
          longitude: IPGeo.longitude,
          latitude: IPGeo.latitude,
          precision: random.int(10, 5000)
        },
        screen: {
          mode: 0,
          width: screen.width,
          height: screen.height,
          _value: `${screen.width} x ${screen.height}`
        },
        fonts: {
          mode: 1,
          value: fontList.sort(() => Math.random() - 0.5).slice(0, random.int(1, 10))
        },
        canvas: {
          mode: 1,
          r: random.int(-10, 10),
          g: random.int(-10, 10),
          b: random.int(-10, 10),
          a: random.int(-10, 10)
        },
        'webgl-img': {
          mode: 1,
          r: random.int(-10, 10),
          g: random.int(-10, 10),
          b: random.int(-10, 10),
          a: random.int(-10, 10)
        },
        webgl: {
          mode: 1,
          vendor: this.WebGLVendors[random.int(0, this.WebGLVendors.length - 1)]
          // render: this.WebGLRenders[random.int(0, this.WebGLRenders.length - 1)],
        },
        'audio-context': {
          mode: 1,
          channel: random.float(0, 0.0000001),
          analyer: random.float(0, 0.1)
        },
        media: { mode: 1 },
        'client-rects': {
          mode: 1,
          width: random.float(-1, 1),
          height: random.float(-1, 1)
        },
        speech_voices: {
          mode: 1,
          value: genRandomSpeechVoices()
        },
        ssl: {
          mode: 0,
          value: []
        },
        cpu: { mode: 1, value: cpuCore },
        memory: { mode: 1, value: memorySize },
        'device-name': { mode: 1, value: genRandomComputerName() },
        mac: { mode: 1, value: genRandomMacAddr() },
        dnt: { mode: 1, value: 0 },
        'port-scan': { mode: 1, value: [] },
        gpu: { mode: 1, value: 1 }
      }
    },
    getCurrentTimeZone() {
      if (!this.cachedTimeZone) {
        const timezoneOffset = new Date().getTimezoneOffset() / -60
        this.cachedTimeZone = TimeZones.find(item => item.offset === timezoneOffset)
      }
      return this.cachedTimeZone
    },
    resetForm() {
      this.$nextTick(() => {
        this.form = this.getDefaultForm()
      })
    },
    RandomFingerprint() {
      const { id, name, timestamp, proxy } = this.form
      this.$nextTick(() => {
        this.form = {
          ...this.getDefaultForm(),
          id,
          name,
          timestamp,
          proxy: { ...proxy }
        }
      })
    },
    handleCreate() {
      this.resetForm()
      this.formTab = 'basic'
      this.dialogStatus = 'create'
      this.dialogFormVisible = true
      this.$nextTick(() => {
        this.$refs['dataForm'].clearValidate()
      })
    },
    onCreateData() {
      this.$refs['dataForm'].validate(async (valid, result) => {
        if (valid) {
          this.form.timestamp = Date.now()
          this.preProcessData(this.form)
          await addBrowser(this.form, this.$t('browser.browser'))

          this.getList()
          this.dialogFormVisible = false
          this.$notify({
            title: this.$t('browser.success'),
            message: this.$t('browser.create') + this.$t('browser.success'),
            type: 'success',
            duration: 2000
          })
        } else {
          const arr = Object.values(result)
            .map(item => this.$t('browser.' + item[0].field) + item[0].message)
            .slice(0, 1)

          this.$message({
            type: 'error',
            dangerouslyUseHTMLString: true,
            message: '<p>' + arr.join('</p><p>') + '</p>'
          })
        }
      })
    },
    async processUpdateData() {
      for (let i = 0; i < this.list.length; i++) {
        const item = this.list[i]
        if (this.processData(item)) {
          await updateBrowser(item)
        }
      }
    },
    processData(data) {
      let changed = false

      const { proxy, ua, chrome_version } = data
      if (proxy.mode === 2) {
        let oldProxy = proxy.value
        if (oldProxy && !proxy.host) {
          oldProxy = oldProxy.replace(/#.*/, '')
          let protocol
          if (oldProxy.includes('@socks')) {
            protocol = 'SOCKS5'
            oldProxy = 'http://' + oldProxy.replace('@socks', '')
          } else if (!oldProxy.includes('://')) {
            oldProxy = 'http://' + oldProxy
          }
          try {
            const proxyURL = new URL(oldProxy)
            proxy.protocol = protocol || proxyURL.protocol.replace(':', '').toUpperCase()
            proxy.host = proxyURL.hostname
            proxy.port = proxyURL.port
            proxy.user = proxyURL.username
            proxy.pass = proxyURL.password

            changed = true
          } catch (ex) {
            console.warn('Parse Proxy Error: ', ex)
          }

          // proxy.value = ''
        }
      }
      if (ua.mode === 1) {
        if (ua.value.includes("'")) {
          ua.value = ua.value.replace(/^'|'$/g, '')
          changed = true
        }
      }
      if (typeof data['sec-ch-ua'] !== 'undefined' && data['sec-ch-ua'] && typeof data['sec-ch-ua'].value === 'string') {
        data['sec-ch-ua'].value = [
          { brand: 'Chromium', version: chromiumCoreVer },
          { brand: 'Not=A?Brand', version: '99' }
        ]
        changed = true
      }
      if (data['ua-full-version'] === undefined) {
        const chrome_version_num = chrome_version === '默认' ? chromiumCoreVer : chrome_version
        const chromeVer = Versions.find(item => Number(item.split('.')[0]) === chrome_version_num)
        data['ua-full-version'] = {
          mode: 1,
          value: getUaFullVersion(uaFullVersions, chromeVer)
        }
        changed = true
      }

      return changed
    },
    preProcessData(data) {
      const { proxy } = data
      if (proxy.mode === 2) {
        let url = proxy.protocol.toLowerCase() + '://'
        if (proxy.user) {
          url += proxy.user + ':' + proxy.pass + '@'
        }
        url += proxy.host
        if (proxy.port) {
          url += ':' + proxy.port
        }

        proxy.url = url
      }

      data['sec-ch-ua'].value = data['sec-ch-ua'].value.filter(item => {
        return item.brand && item.version
      })
    },
    handleUpdate(row) {
      this.resetForm()
      this.formTab = 'basic'
      this.dialogStatus = 'update'
      this.dialogFormVisible = true
      this.$nextTick(() => {
        this.form = Object.assign(this.form, row) // copy obj
        const cookie = this.form.cookie.value
        if (cookie && typeof cookie === 'object') {
          this.form.cookie.value = JSON.stringify(this.form.cookie.value)
        }
        this.form.timestamp = new Date(this.form.timestamp)
        this.$refs['dataForm'].clearValidate()
      })
    },
    onUpdateData() {
      this.$refs['dataForm'].validate(async (valid, result) => {
        if (valid) {
          const tempData = Object.assign({}, this.form)
          console.log('submit', tempData)
          tempData.timestamp = +new Date(tempData.timestamp) // change Thu Nov 30 2017 16:41:05 GMT+0800 (CST) to 1512031311464
          this.preProcessData(tempData)
          await updateBrowser(tempData)
          this.getList()
          this.dialogFormVisible = false
          this.$notify({
            title: this.$t('browser.success'),
            message: this.$t('browser.update') + this.$t('browser.success'),
            type: 'success',
            duration: 2000
          })
        } else {
          const arr = Object.values(result)
            .map(item => this.$t('browser.' + item[0].field) + item[0].message)
            .slice(0, 1)

          this.$message({
            type: 'error',
            dangerouslyUseHTMLString: true,
            message: '<p>' + arr.join('</p><p>') + '</p>'
          })
        }
      })
    },
    handleDelete(row, index) {
      this.$confirm(this.$t('browser.delete_confirm').replace('${name}', row.name))
        .then(async () => {
          await deleteBrowser(row.id)
          this.getList()
          this.$notify({
            title: this.$t('browser.success'),
            message: this.$t('browser.delete') + this.$t('browser.success'),
            type: 'success',
            duration: 2000
          })
        })
        .catch(() => {})
    },
    async handleLaunch(row) {
      if (row.proxy && row.proxy.API) {
        this.GetAPIProxy(row)
      }
      row.runLoading = true
      try {
        await chromeSend('launchBrowser', row.id.toString())
        this.recordRecent(row.id)
      } catch (e) {
        row.runLoading = false
        this.$notify.error({ title: '启动失败', message: String((e && e.message) || e), duration: 6000 })
      }
    },
    async handleClose(row) {
      row.runLoading = true
      try {
        await chromeSend('closeBrowser', row.id.toString())
        await updateRuningState()
      } catch (e) {
        row.runLoading = false
        this.$notify.error({ title: '关闭失败', message: String((e && e.message) || e), duration: 6000 })
      }
    },
    showDisclaimer() {
      const zh = this.$i18n && this.$i18n.locale === 'zh'
      this.$alert(
        zh
          ? 'VB 为开源指纹浏览器控制台，使用开源 Chromium 内核，不连接任何作者服务器，也不包含原版闭源组件。<br><br>程序数据保存在 %LOCALAPPDATA%\\VB；首次启动只读扫描并导入原版 VirtualBrowser 数据，导入前会自动快照，不会修改原版目录。<br><br>请遵守目标网站的使用条款及当地法律法规，合理合规使用。'
          : 'VB is an open-source fingerprint browser console using open-source Chromium. It does not contact any author server or include the original closed-source components.<br><br>App data is stored in %LOCALAPPDATA%\\VB. On first launch it reads the original VirtualBrowser data read-only and takes a snapshot before importing; the original directory is never modified.<br><br>Please comply with target site terms and applicable laws.',
        zh ? '免责声明' : 'Disclaimer',
        { dangerouslyUseHTMLString: true, confirmButtonText: zh ? '知道了' : 'OK' }
      )
    },
    onReRandomComputerName() {
      this.form['device-name'].value = genRandomComputerName()
    },
    onReRandomAddr() {
      this.form.mac.value = genRandomMacAddr()
    },
    getZone(offset) {
      const sign = offset > 0 ? '+' : '-'
      const hours = Math.floor(Math.abs(offset))
      const decimal = Math.abs(offset) - hours
      const minutes = Math.round(decimal * 60)
      const paddedMinutes = minutes < 10 ? '0' + minutes : minutes.toString()
      return `UTC${sign}${hours}:${paddedMinutes}`
    },
    onCopy() {
      this.copied = true
      clearTimeout(tooltipTimer)
      tooltipTimer = setTimeout(() => {
        this.copied = false
      }, 3000)
    },
    onImport({ raw: file }) {
      const reader = new FileReader()
      reader.onload = async e => {
        const jsonStr = e.target.result

        let json
        try {
          json = JSON.parse(jsonStr)
          if (!Array.isArray(json) && json && Array.isArray(json.users)) json = json.users
          if (!Array.isArray(json)) throw new Error('文件内容应为环境数组')
          let okCount = 0
          for (let i = 0; i < json.length; i++) {
            if (json[i] && typeof json[i] === 'object') {
              await addBrowser(json[i])
              okCount++
            }
          }

          this.getList()
          this.$notify({
            title: this.$t('browser.success'),
            message: `导入${okCount}条数据`,
            type: 'success',
            duration: 3000
          })
        } catch (ex) {
          this.$notify({
            title: '导入失败',
            message: `${ex.message}`,
            type: 'error',
            duration: 3000
          })
        }
      }
      reader.readAsText(file)
    },
    onExport() {
      this.openExportDialog()
    },
    saveEnvCols() {
      try {
        localStorage.setItem('vb_env_cols', JSON.stringify(this.envCols))
      } catch (e) {
        // ignore
      }
    },
    fmtLogTime(ts) {
      if (!ts) return ''
      const d = new Date(Number(ts))
      if (isNaN(d.getTime())) return ''
      const pad = n => String(n).padStart(2, '0')
      return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
    },
    async loadEnvLog() {
      if (!this.envLogRow) return
      try {
        const ret = await chromeSendTimeout('getEnvLogs', 5000, String(this.envLogRow.id))
        const val = ret && ret.data !== undefined ? ret.data : ret
        if (val && typeof val === 'object') {
          this.envLogData = {
            info: val.info || {},
            logs: Array.isArray(val.logs) ? val.logs : []
          }
        }
      } catch (e) {
        // ignore polling errors
      }
    },
    openEnvLog(row) {
      this.envLogRow = row
      this.envLogData = { info: {}, logs: [] }
      this.envLogVisible = true
      this.$nextTick(() => {
        this.loadEnvLog()
        this.stopEnvLog()
        this.envLogTimer = setInterval(() => this.loadEnvLog(), 2500)
      })
    },
    stopEnvLog() {
      if (this.envLogTimer) {
        clearInterval(this.envLogTimer)
        this.envLogTimer = null
      }
    },
    downloadEnvLog() {
      const row = this.envLogRow || {}
      const info = this.envLogData.info || {}
      const header = [
        `环境：${row.name || '-'} (ID ${row.id || '-'})`,
        `状态：${info.running ? '运行中' : '未运行'}  PID：${info.pid || '-'}`,
        `启动耗时：${info.launchMs || '-'} ms`,
        `日志文件：${info.logFile || '-'}`,
        ''
      ]
      const lines = (this.envLogData.logs || []).map(l => {
        const d = new Date(Number(l.t) || 0)
        const stamp = l.t && !isNaN(d.getTime()) ? d.toISOString() : ''
        return `${stamp} ${l.msg}`
      })
      const blob = new Blob([header.join('\n') + '\n' + lines.join('\n')], { type: 'text/plain;charset=utf-8' })
      saveAs(blob, `env-${row.id || 'unknown'}-log.txt`)
    },
    async clearEnvLog() {
      if (!this.envLogRow) return
      try {
        await this.$confirm('确定清空该环境的日志文件吗？', '清空日志', { type: 'warning' })
      } catch (e) {
        return
      }
      try {
        await chromeSend('clearEnvLogs', String(this.envLogRow.id))
        await this.loadEnvLog()
        this.$message.success('日志已清空')
      } catch (e) {
        this.$message.error(String((e && e.message) || e))
      }
    },
    onEnvSortChange({ prop, order }) {
      this.envSort = { prop: prop || null, order: order || null }
      try {
        localStorage.setItem('vb_env_sort', JSON.stringify(this.envSort))
      } catch (e) {
        // ignore
      }
    },
    openExportDialog() {
      if (this.selectedRows.length > 0) this.exportScope = 'selected'
      else if (this.list.length > 0) this.exportScope = 'filtered'
      else this.exportScope = 'all'
      this.exportFormat = 'json'
      this.exportVisible = true
    },
    csvCell(v) {
      const s = v === undefined || v === null ? '' : String(v)
      if (/[",\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"'
      return s
    },
    proxyLabel(row) {
      const p = row.proxy || {}
      const mode = Number(p.mode)
      if (mode === 1) return '不使用代理'
      if (mode === 2) return `${p.protocol || 'HTTP'} ${p.host || ''}:${p.port || ''}`
      return '系统代理'
    },
    fmtTime(ts) {
      if (!ts) return ''
      const d = new Date(Number(ts))
      if (isNaN(d.getTime())) return ''
      const pad = n => String(n).padStart(2, '0')
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
    },
    doExportFile() {
      const rows = this.exportRows || []
      if (!rows.length) {
        this.$message.warning('当前范围没有可导出的环境')
        return
      }
      const now = new Date()
      const pad = n => String(n).padStart(2, '0')
      const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
      if (this.exportFormat === 'csv') {
        const headers = ['序号', '名称', '分组', '代理', '操作系统', '备注', '创建时间']
        const lines = [headers.join(',')]
        rows.forEach((row, i) => {
          const cells = [
            String(row.id !== undefined ? row.id : i + 1),
            row.name || '',
            row.group || '',
            this.proxyLabel(row),
            row.os || '',
            row.note || row.remark || '',
            this.fmtTime(row.timestamp)
          ].map(this.csvCell)
          lines.push(cells.join(','))
        })
        const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })
        saveAs(blob, `VB_env_${stamp}.csv`)
      } else {
        const blob = new Blob([JSON.stringify(rows, null, 2)], { type: 'application/json;charset=utf-8' })
        saveAs(blob, `VB_env_${stamp}.json`)
      }
      this.exportVisible = false
      this.$notify({ title: '导出成功', message: `已导出 ${rows.length} 个环境（${this.exportFormat.toUpperCase()}）`, type: 'success', duration: 2200 })
    },
    async checkProxy() {
      this.checkProxyState.checking = true
      this.preProcessData(this.form)
      let timeout = false
      const ret = await chromeSendTimeout('checkProxy', 10 * 1000, this.form.proxy.url).catch(
        err => {
          timeout = err === 'timeout'
        }
      )
      this.$alert(
        `<p>代理：${this.form.proxy.url}</p>
        <p style="color:${ret ? '#67C23A' : '#F56C6C'}">检测${
          ret ? '成功' : timeout ? '超时' : '失败'
        }</p>`,
        '代理检测',
        {
          type: ret ? 'success' : 'error',
          dangerouslyUseHTMLString: true
        }
      )
      this.checkProxyState.checking = false
    },
    setAPI(data) {
      this.$set(this.form.proxy, 'API', data)
    },
    async fetchAndParseAPI(apiData) {
      const response = await fetch(apiData)
      if (!response.ok) {
        this.$notify({
          title: '错误提示',
          message: '响应错误，请检查API接口有效性',
          type: 'warning',
          duration: 2000
        })
        throw new Error(`网络响应不是 ok，状态码为：${response.status}`)
      }

      let data
      const clonedResponse = response.clone()
      try {
        data = await response.json()
      } catch (jsonError) {
        const text = await clonedResponse.text()
        const parts = text.split(':')
        switch (parts.length) {
          case 4:
            data = { user: parts[0] || '', pass: parts[1] || '', ip: parts[2], port: parts[3] }
            break
          case 2:
            data = { ip: parts[0], port: parts[1] }
            break
          default:
            this.$notify({
              title: '错误提示',
              message:
                '响应格式既不是有效的JSON格式也不是有效的[ip:端口]或[用户名:密码:IP:端口]格式',
              type: 'warning',
              duration: 2000
            })
            throw new Error(
              '响应格式既不是有效的 JSON 也不是有效的 ip:port 或 用户名:密码:IP:端口 格式'
            )
        }
      }

      if (!data || !data.ip || !data.port) {
        this.$notify({
          title: '错误提示',
          message: '响应不包含ip或端口',
          type: 'warning',
          duration: 2000
        })
        throw new Error('API 响应不包含 ip 或 port')
      }

      return data
    },

    updateProxyData(proxyData, data) {
      proxyData.host = data.ip
      proxyData.port = data.port
      proxyData.user = data.user || ''
      proxyData.pass = data.pass || ''
    },

    async checkAPIProxy() {
      try {
        const data = await this.fetchAndParseAPI(this.form.proxy.API)
        this.updateProxyData(this.form.proxy, data)
        this.onUpdateData()
      } catch (error) {
        console.error('请求代理 API 失败:', error)
        return
      }
      this.checkProxy()
    },
    async GetAPIProxy(row) {
      try {
        const data = await this.fetchAndParseAPI(row.proxy.API)
        this.updateProxyData(row.proxy, data)
        this.onUpdateRowData(row)
        this.getList()
      } catch (error) {
        console.error('请求代理 API 失败:', error)
        return
      }
      this.checkProxy(row)
    },
    onUpdateRowData(row) {
      if (!row || typeof row !== 'object') {
        console.error('The provided row is undefined or not an object.')
        return
      }

      row.timestamp = +new Date()
      this.preProcessData(row)
      updateBrowser(row)
      this.getList()
      this.dialogFormVisible = false
      this.$notify({
        title: this.$t('browser.success'),
        message: this.$t('browser.update') + this.$t('browser.success'),
        type: 'success',
        duration: 2000
      })
    },
    onAddBrand() {
      this.form['sec-ch-ua'].value.push({ brand: '', version: '' })
    },
    onRemoveBrand(brand) {
      this.form['sec-ch-ua'].value = this.form['sec-ch-ua'].value.filter(item => {
        return item.brand !== brand
      })
    },
    async handleBatchCreate() {
      if (!this.form.numberOfEnvironments || this.form.numberOfEnvironments < 1) {
        this.$message.error('无效的环境数量')
        return
      }
      for (let i = 0; i < this.form.numberOfEnvironments; i++) {
        const newEnvironmentData = this.getDefaultForm()
        newEnvironmentData.timestamp = Date.now()
        const uaData = this.updateChromeVer(newEnvironmentData.chrome_version)
        newEnvironmentData.ua.value = uaData.ua
        newEnvironmentData['ua-full-version'].value = uaData.uaFullVersion

        if (this.form.proxyAPI) {
          newEnvironmentData.proxy.API = this.form.proxyAPI
          newEnvironmentData.proxy.protocol = this.form.proxyType
          newEnvironmentData.proxy.mode = 2
        }
        if (this.form.proxyType === '默认') {
          newEnvironmentData.proxy.mode = 0
        }
        if (this.form.proxyType === '不使用代理') {
          newEnvironmentData.proxy.mode = 1
        }
        this.preProcessData(newEnvironmentData)
        try {
          await addBrowser(newEnvironmentData)
          this.$notify({
            title: this.$t('browser.success'),
            message: this.$t('browser.create') + this.$t('browser.success'),
            type: 'success',
            duration: 2000
          })
        } catch (error) {
          this.$message.error('创建环境失败: ' + error.message)
          break
        }
      }

      this.form.numberOfEnvironments = 1
      this.form.proxyType = '默认'
      this.form.proxyAPI = ''

      this.getList()
      this.dialogVisible = false
    },
    updateChromeVer(val) {
      if (val === '默认') {
        val = chromiumCoreVer
      }
      const curVers = Versions.filter(item => Number(item.split('.')[0]) === val)
      this.chromeVer = curVers[random.int(0, curVers.length - 1)]
      const UaValue = genUserAgent(osVer, this.chromeVer)
      const UaFullVersion = getUaFullVersion(uaFullVersions, this.chromeVer)
      return {
        ua: UaValue,
        uaFullVersion: UaFullVersion
      }
    },
    async handleBatchDelete() {
      if (this.selectedRows.length === 0) {
        this.$notify({
          title: '错误提示',
          message: '至少需要勾选一个环境',
          type: 'warning',
          duration: 2000
        })
        return
      }

      this.$confirm(
        this.$t('browser.delete_confirm').replace(
          '${name}',
          this.selectedRows.map(row => row.name).join(', ')
        )
      )
        .then(async () => {
          try {
            for (const row of this.selectedRows) {
              await deleteBrowser(row.id)
            }

            this.getList()
            this.$notify({
              title: this.$t('browser.success'),
              message:
                `${this.selectedRows.length} ` +
                this.$t('browser.delete') +
                this.$t('browser.success'),
              type: 'success',
              duration: 2000
            })
          } catch (error) {
            console.error('Error during batch delete:', error)
          }
        })
        .catch(() => {})
    },
    async showSettingsDialog() {
      const store = await getGlobalData()
      this.apiLink = store.apiLink || ''
      console.log('this.apiLink', store)
      this.showSetDialog = true
    },
    async saveSettings() {
      const GlobalData = await getGlobalData()
      if (this.apiLink && this.apiLink !== GlobalData.apiLink) {
        await setGlobalData('apiLink', this.apiLink)
        console.log('API链接已保存:', this.apiLink)
      }

      this.$notify({
        title: '保存成功',
        message: '保存成功',
        type: 'success',
        duration: 2000
      })
      this.showSetDialog = false
    },
    async checkApiLinkSet() {
      const store = await getGlobalData()
      const storedApiLink = store.apiLink
      if (storedApiLink) {
        this.apiLink = storedApiLink
      }
      // No forced dialog: IP lookup API is optional, and the worker page has
      // a built-in open endpoint fallback.
    },
    async searchList() {
      try {
        let fullList = await getBrowserList()
        this.allList = fullList.slice()
        fullList = fullList.filter(item => {
          return this.listQuery.group === '' || item.group === this.listQuery.group
        })

        if (this.listQuery.title) {
          const searchQueryLower = this.listQuery.title.toLowerCase()
          this.list = fullList.filter(item => {
            const text = [item.name, item.id, item.group, item.note, item.remark]
              .filter(v => v !== undefined && v !== null)
              .join(' ')
              .toLowerCase()
            return text.includes(searchQueryLower)
          })
        } else {
          this.list = fullList
        }
      } catch (error) {
        console.error('Search failed:', error)
      }
    },
    handleBatchSetGroup() {
      if (this.selectedRows.length === 0) {
        this.$notify({
          title: '错误提示',
          message: '至少需要勾选一个环境',
          type: 'warning',
          duration: 2000
        })
        return
      }
      this.selectedGroup = this.$t('group.default')
      this.currentEditingRow = null
      this.dialogBatchSetGroupVisible = true
    },
    requireSelection() {
      if (this.selectedRows.length === 0) {
        this.$notify({ title: '错误提示', message: '至少需要勾选一个环境', type: 'warning', duration: 2000 })
        return false
      }
      return true
    },
    async handleBatchStop() {
      if (!this.requireSelection()) return
      const running = this.selectedRows.filter(r => (this.runningIds || []).includes(String(r.id)))
      if (!running.length) {
        this.$message.info('所选环境中没有正在运行的窗口')
        return
      }
      for (const row of running) {
        try {
          await chromeSend('closeBrowser', String(row.id))
        } catch (e) {
          // ignore
        }
      }
      await updateRuningState()
      await this.getList()
      this.$notify({ title: '已停止', message: `已关闭 ${running.length} 个环境窗口`, type: 'success', duration: 2000 })
    },
    async handleBatchClone() {
      if (!this.requireSelection()) return
      let count = 0
      for (const row of this.selectedRows) {
        try {
          const copy = JSON.parse(JSON.stringify(row))
          delete copy.id
          delete copy.isRunning
          delete copy.runLoading
          copy.name = `${row.name || '环境'} 副本`
          copy.timestamp = Date.now()
          await addBrowser(copy, this.$t('browser.browser'))
          count++
        } catch (e) {
          console.error('clone failed', e)
        }
      }
      await this.getList()
      this.$notify({ title: '克隆完成', message: `已克隆 ${count} 个环境`, type: 'success', duration: 2200 })
    },
    handleBatchSetProxy() {
      if (!this.requireSelection()) return
      this.batchProxyMode = 'system'
      this.batchProxyId = ''
      this.batchProxyVisible = true
    },
    async applyBatchProxy() {
      let proxyData
      if (this.batchProxyMode === 'none') {
        proxyData = { ...(this.form.proxy || {}), mode: 1 }
      } else if (this.batchProxyMode === 'library') {
        const p = (this.proxyList || []).find(x => x.id === this.batchProxyId)
        if (!p) {
          this.$message.warning('请选择代理库中的代理')
          return
        }
        proxyData = {
          ...(this.form.proxy || {}),
          mode: 2,
          protocol: String(p.protocol || 'HTTP').toUpperCase(),
          host: p.host || '',
          port: String(p.port || ''),
          user: p.user || '',
          pass: p.pass || ''
        }
      } else {
        proxyData = { ...(this.form.proxy || {}), mode: 0 }
      }
      for (const row of this.selectedRows) {
        row.proxy = { ...(row.proxy || {}), ...proxyData }
        await updateBrowser(row)
      }
      this.batchProxyVisible = false
      await this.getList()
      this.$notify({ title: '已更新', message: `已为 ${this.selectedRows.length} 个环境设置代理`, type: 'success', duration: 2200 })
    },
    handleBatchSetNote() {
      if (!this.requireSelection()) return
      this.batchNoteText = ''
      this.batchNoteVisible = true
    },
    async applyBatchNote() {
      const val = String(this.batchNoteText || '').trim()
      for (const row of this.selectedRows) {
        row.note = val
        row.remark = val
        await updateBrowser(row)
      }
      this.batchNoteVisible = false
      await this.getList()
      this.$notify({ title: '已保存', message: `已更新 ${this.selectedRows.length} 个环境的备注`, type: 'success', duration: 2000 })
    },
    async applyBatchSetGroup() {
      if (!this.selectedGroup) {
        this.$notify({
          title: '操作失败',
          message: '请先选择一个分组',
          type: 'warning',
          duration: 2000
        })
        return
      }

      if (this.currentEditingRow) {
        this.currentEditingRow.group = this.selectedGroup
        await updateBrowser(this.currentEditingRow)
      } else {
        for (let i = 0; i < this.selectedRows.length; i++) {
          const row = this.selectedRows[i]
          row.group = this.selectedGroup
          await updateBrowser(row)
        }
      }

      this.$notify({
        title: '操作成功',
        message: '分组更新成功',
        type: 'success',
        duration: 2000
      })
      this.dialogBatchSetGroupVisible = false
      this.getList()
    },
    async handleEditGroup(row) {
      this.selectedGroup = row.group || this.$t('group.default')
      this.currentEditingRow = row
      this.dialogBatchSetGroupVisible = true
    }
  }
}
</script>

<style lang="scss" scoped>
@import '@/styles/element-variables.scss';

.filter-container {
  display: flex;
  justify-content: space-between;

  .filter-item:not(:last-child) {
    margin-right: 10px;
  }
}

.flex {
  display: flex;
  align-items: center;
}

.formDlg {
  ::v-deep {
    .el-dialog {
      min-width: 400px;
    }
    .tips {
      font-size: 12px;
      color: #999;
      line-height: 1.5;
      margin-top: 5px;
    }
    .el-dialog__body {
      padding-top: 5px;
      padding-bottom: 0;
    }
    .el-timeline {
      padding: 0;

      .el-timeline-item {
        padding-bottom: 5px;
      }
      .el-timeline-item__tail {
        border-color: $--color-primary;
      }
      .el-timeline-item__node {
        background-color: $--color-primary;
      }

      .el-timeline-item__content {
        h3 {
          color: $--color-primary;
          margin: 0;
          font-size: 1em;
        }
      }
    }
    .el-form-item {
      margin-bottom: 15px;
      margin-right: 5px;
    }
    .el-form-item__label {
      font-size: 12px;
      word-break: keep-all;
    }
    .custom-sec-ua {
      margin-top: 5px;

      .item {
        display: flex;
        align-items: flex-start;
      }
    }
  }

  .drawer-content {
    height: calc(100vh - 80px);
    display: flex;
    flex-direction: column;

    .form-wrap {
      overflow-y: auto;
      padding: 10px 20px;
    }
    .dialog-footer {
      padding: 20px;
      text-align: center;

      ::v-deep {
        .el-button {
          width: 150px;
        }
      }
    }
  }
}

.dialog-cookie {
  ::v-deep {
    .el-dialog__body {
      padding: 10px 20px;
    }
  }
}

</style>
